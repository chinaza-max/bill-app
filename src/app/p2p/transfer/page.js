"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Building2,
  Wallet,
  Eye,
  Copy,
  RefreshCw,
  Loader2,
  CheckCircle2,
  XCircle,
  HelpCircle,
  BadgeCheck,
  Hash,
  User,
  Banknote,
  Shield,
  AlertCircle,
  Sparkles,
  ArrowRight,
  Timer,
  PlusCircle,
  Info,
  X,
} from "lucide-react";
import { motion, AnimatePresence, useAnimation } from "framer-motion";
import { useRouter } from "next/navigation";
import ProtectedRoute from "@/app/component/protect";
import { useSelector } from "react-redux";
import { useQuery } from "@tanstack/react-query";
import useRequest from "@/hooks/useRequest";
import getErrorMessage from "@/app/component/error";

// ── Polling config ────────────────────────────────────────────────────────────
const POLL_INTERVAL_MS  = 5000;
const MAX_POLL_ATTEMPTS = 47;
const INITIAL_DELAY_MS  = 3000;

// ── Account TTL: 4 min ───────────────────────────────────────────────────────
const ACCOUNT_TTL_SECONDS = 240;

// ── Fund Wallet min ──────────────────────────────────────────────────────────
const FUND_WALLET_MIN = 100;

const CONFIRM = {
  IDLE:      "idle",
  CHECKING:  "checking",
  SUCCESS:   "success",
  NOT_FOUND: "not_found",
  ERROR:     "error",
};

const fmt = (n) => Number(n).toLocaleString("en-NG");

const BANK_NAMES = {
  "090286": "Safe Haven MFB",
  "000014": "Access Bank",
  "000004": "United Bank for Africa",
  "000016": "Zenith Bank",
  "000010": "Ecobank",
  "000013": "GTBank",
  "000008": "Polaris Bank",
  "000003": "Sterling Bank",
  "000023": "Citibank",
};
const getBankName = (code) => BANK_NAMES[code] ?? (code ? `Bank (${code})` : "—");

const formatCountdown = (secs) => {
  const m = Math.floor(secs / 60).toString().padStart(2, "0");
  const s = (secs % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
};

// ── useCopy ───────────────────────────────────────────────────────────────────
const useCopy = () => {
  const [copiedKey, setCopiedKey] = useState(null);
  const copy = (text, key) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };
  return { copiedKey, copy };
};

// ── API helpers ───────────────────────────────────────────────────────────────
const fetchMerchantInformation = async (accessToken) => {
  if (!accessToken) return { data: null };
  const selectedMerchantId = localStorage.getItem("selectedMerchantId");
  if (!selectedMerchantId) return { data: null };
  const res = await fetch("/api/user", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId2: selectedMerchantId, accessToken, apiType: "getMerchantInformation" }),
  });
  if (!res.ok) throw new Error(`Error: ${res.status}`);
  return res.json();
};

const fetchChargeSummary = async (accessToken, amount) => {
  if (!accessToken) return { data: null };
  const selectedMerchantId = localStorage.getItem("selectedMerchantId");
  if (!selectedMerchantId) return { data: null };
  const res = await fetch("/api/user", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accessToken, apiType: "getChargeSummary", amount: Number(amount), userId2: selectedMerchantId }),
  });
  if (!res.ok) throw new Error(`Error: ${res.status}`);
  return res.json();
};

const makeOrderPayment = async (accessToken, userId, userId2, amount, amountOrder) => {
  const res = await fetch("/api/user", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accessToken, apiType: "makeOrderPayment", userId, userId2, amount, amountOrder }),
  });
  return res.json();
};

const fetchWalletBalance = async (accessToken) => {
  if (!accessToken) return null;
  const res = await fetch("/api/user", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accessToken, apiType: "getWalletBalance" }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data?.data?.walletBalance ?? data?.walletBalance ?? null;
};

const fundWalletAccount = async (accessToken, amount) => {
  const res = await fetch("/api/user", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accessToken, apiType: "generateAccountVirtual", type: "wallet", amount: Number(amount) }),
  });
  return res.json();
};

// ── Countdown Timer ────────────────────────────────────────────────────────────
const CountdownTimerBanner = ({ onExpire }) => {
  const [secs, setSecs] = useState(ACCOUNT_TTL_SECONDS);
  const ref = useRef(null);

  useEffect(() => {
    ref.current = setInterval(() => {
      setSecs((p) => {
        if (p <= 1) { clearInterval(ref.current); onExpire?.(); return 0; }
        return p - 1;
      });
    }, 1000);
    return () => clearInterval(ref.current);
  }, [onExpire]);

  const pct    = (secs / ACCOUNT_TTL_SECONDS) * 100;
  const urgent = secs <= 120;
  const danger = secs <= 30;

  const bgColor   = danger ? "#ef4444" : urgent ? "#f59e0b" : "#10b981";
  const bgLight   = danger ? "rgba(239,68,68,0.08)" : urgent ? "rgba(245,158,11,0.08)" : "rgba(16,185,129,0.08)";
  const borderClr = danger ? "rgba(239,68,68,0.25)" : urgent ? "rgba(245,158,11,0.25)" : "rgba(16,185,129,0.25)";
  const label     = danger ? "⚠️ Expiring very soon!" : urgent ? "⏳ Account expiring" : "✅ Account valid for";

  const R    = 18;
  const circ = 2 * Math.PI * R;
  const dash = circ - (pct / 100) * circ;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      className="rounded-2xl overflow-hidden"
      style={{ background: bgLight, border: `1.5px solid ${borderClr}` }}
    >
      <div className="h-1 w-full" style={{ background: "rgba(0,0,0,0.06)" }}>
        <motion.div
          className="h-full rounded-full"
          style={{ background: bgColor, width: `${pct}%`, transition: "width 1s linear, background 0.4s" }}
        />
      </div>
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="relative flex-shrink-0" style={{ width: 44, height: 44 }}>
          <svg width="44" height="44" viewBox="0 0 44 44">
            <circle cx="22" cy="22" r={R} fill="none" stroke="rgba(0,0,0,0.08)" strokeWidth="3.5" />
            <circle
              cx="22" cy="22" r={R} fill="none"
              stroke={bgColor} strokeWidth="3.5" strokeLinecap="round"
              strokeDasharray={circ} strokeDashoffset={dash}
              transform="rotate(-90 22 22)"
              style={{ transition: "stroke-dashoffset 1s linear, stroke 0.4s" }}
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <Timer style={{ color: bgColor }} className="h-3.5 w-3.5" />
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: bgColor }}>{label}</p>
          <p className="text-[26px] font-bold leading-none tabular-nums" style={{ color: bgColor, fontFamily: "ui-monospace, monospace" }}>
            {formatCountdown(secs)}
          </p>
          <p className="text-[10px] mt-0.5" style={{ color: bgColor, opacity: 0.65 }}>
            {secs === 0 ? "Expired — generate a new account" : "Transfer before this timer runs out"}
          </p>
        </div>
        {urgent && secs > 0 && (
          <div className="relative w-3 h-3 flex-shrink-0">
            <span className="absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping" style={{ background: bgColor }} />
            <span className="relative inline-flex rounded-full w-3 h-3" style={{ background: bgColor }} />
          </div>
        )}
      </div>
    </motion.div>
  );
};

// ── InfoRow ───────────────────────────────────────────────────────────────────
const InfoRow = ({ icon: Icon, iconBg, iconColor, label, value, onCopy, isCopied }) => (
  <div className="flex items-center gap-3 py-3.5 border-b border-gray-50 last:border-0">
    <div className={`w-9 h-9 rounded-2xl flex items-center justify-center flex-shrink-0 ${iconBg}`}>
      <Icon className={`h-4 w-4 ${iconColor}`} />
    </div>
    <div className="flex-1 min-w-0">
      <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-0.5">{label}</p>
      <p className="text-[15px] font-semibold text-gray-800 truncate" style={{ fontFamily: "ui-monospace, monospace" }}>{value}</p>
    </div>
    {onCopy && (
      <motion.button
        whileTap={{ scale: 0.86 }}
        onClick={onCopy}
        className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 transition-all"
        style={{ background: isCopied ? "#d1fae5" : "#f3f4f6" }}
      >
        {isCopied
          ? <Check className="h-3.5 w-3.5 text-emerald-600" />
          : <Copy className="h-3.5 w-3.5 text-gray-400" />}
      </motion.button>
    )}
  </div>
);

// ─── Spotlight Tour ────────────────────────────────────────────────────────────
// Each step declares what UI state must be present for that element to exist.
// `alwaysVisible` = element is mounted regardless of user input (nav bar, wallet card, amount input)
// Steps without `alwaysVisible` are skipped if their DOM node isn't found.
const ALL_TOUR_STEPS = [
  {
    id: "tour-back",
    title: "Go back",
    body: "Tap here to return to the P2P merchant list. The refresh icon on the right updates your wallet balance.",
    alwaysVisible: true,
  },
  {
    id: "tour-wallet",
    title: "Wallet balance",
    body: "This shows your current wallet balance and the merchant's accepted amount range (Min – Max) for this transfer.",
    alwaysVisible: true,
  },
  {
    id: "tour-amount",
    title: "Enter amount",
    body: "Type how much you want to send to the merchant. The fee breakdown appears below as you type.",
    alwaysVisible: true,
  },
  {
    id: "tour-payment",
    title: "Choose how to pay",
    body: "Bank Transfer includes an extra bank processing fee. Wallet Pay deducts directly from your wallet balance and waives that bank fee — if your balance is too low, you can fund your wallet right from here.",
    // Only rendered after a valid amount + charge data is loaded
  },
  {
    id: "tour-account",
    title: "Get your transfer account",
    body: "If you choose Bank Transfer, tap Generate Account here to get a one-time bank account number. Send the exact amount shown before the timer runs out, then come back to confirm.",
    // Only rendered when transferType === "direct"
  },
  {
    id: "tour-footer",
    title: "Confirm or pay",
    body: "For bank transfer, tap I have Sent the Money once you've made the transfer — we'll check and confirm automatically. For wallet, slide to pay instantly.",
    // Only rendered when a transfer type is selected
  },
];

const SpotlightTour = ({ onFinish }) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect]           = useState(null);
  const [activeStep, setActiveStep] = useState(null);

  // Find the next step whose DOM element actually exists, starting from `from`
  const findNextVisibleStep = useCallback((from) => {
    for (let i = from; i < ALL_TOUR_STEPS.length; i++) {
      const el = document.getElementById(ALL_TOUR_STEPS[i].id);
      if (el) return i;
    }
    return null; // no more visible steps
  }, []);

  // Find the previous step whose DOM element exists, starting from `from`
  const findPrevVisibleStep = useCallback((from) => {
    for (let i = from; i >= 0; i--) {
      const el = document.getElementById(ALL_TOUR_STEPS[i].id);
      if (el) return i;
    }
    return null;
  }, []);

  // On mount and whenever stepIndex changes, resolve the real step and rect
  useEffect(() => {
    // First try the requested stepIndex; if not in DOM, walk forward to find one
    const resolvedIndex = findNextVisibleStep(stepIndex);
    if (resolvedIndex === null) {
      // No more visible steps — tour is done
      onFinish();
      return;
    }
    // If the step we resolved is different from requested, update index
    if (resolvedIndex !== stepIndex) {
      setStepIndex(resolvedIndex);
      return; // useEffect will re-run with the new index
    }

    setActiveStep(ALL_TOUR_STEPS[resolvedIndex]);

    const t = setTimeout(() => {
      const el = document.getElementById(ALL_TOUR_STEPS[resolvedIndex].id);
      if (!el) { setRect(null); return; }
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      const t2 = setTimeout(() => {
        const r = el.getBoundingClientRect();
        setRect(r);
      }, 260);
      return () => clearTimeout(t2);
    }, 50);
    return () => clearTimeout(t);
  }, [stepIndex, findNextVisibleStep, onFinish]);

  const handleNext = () => {
    const next = findNextVisibleStep(stepIndex + 1);
    if (next === null) { onFinish(); return; }
    setRect(null);
    setStepIndex(next);
  };

  const handlePrev = () => {
    const prev = findPrevVisibleStep(stepIndex - 1);
    if (prev === null) return;
    setRect(null);
    setStepIndex(prev);
  };

  // Count how many steps are actually visible right now for the progress label
  const visibleStepIndices = ALL_TOUR_STEPS
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => !!document.getElementById(s.id))
    .map(({ i }) => i);

  const visiblePosition = visibleStepIndices.indexOf(stepIndex) + 1;
  const visibleTotal    = visibleStepIndices.length;

  if (!activeStep) return null;

  const pad = 8;
  const highlightStyle = rect
    ? {
        position: "fixed",
        top:    rect.top  - pad,
        left:   rect.left - pad,
        width:  rect.width  + pad * 2,
        height: rect.height + pad * 2,
        borderRadius: 16,
        boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)",
        border: "2px solid #FF9500",
        zIndex: 9998,
        pointerEvents: "none",
        transition: "all 0.3s ease",
      }
    : null; // no overlay at all if rect isn't resolved yet

  let tooltipStyle = {
    position: "fixed",
    left: 16,
    right: 16,
    zIndex: 9999,
    maxWidth: 480,
    margin: "0 auto",
  };
  if (rect) {
    const spaceBelow = window.innerHeight - rect.bottom;
    if (spaceBelow > 200) {
      tooltipStyle.top = rect.bottom + pad + 12;
    } else {
      tooltipStyle.top = Math.max(rect.top - pad - 12 - 190, 12);
    }
  } else {
    // Fallback: center vertically, no dark overlay
    tooltipStyle.top      = "50%";
    tooltipStyle.transform = "translateY(-50%)";
  }

  const hasPrev = findPrevVisibleStep(stepIndex - 1) !== null;
  const isLast  = findNextVisibleStep(stepIndex + 1) === null;

  return (
    <>
      {/* Dark overlay + highlight ring — only when we have a rect */}
      {rect && highlightStyle && (
        <div style={highlightStyle} onClick={onFinish} />
      )}

      {/* Semi-transparent backdrop when no rect (fallback center mode) */}
      {!rect && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.3)", zIndex: 9997 }}
          onClick={onFinish}
        />
      )}

      <motion.div
        key={activeStep.id}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        style={{
          ...tooltipStyle,
          background:   "#fff",
          borderRadius: 16,
          padding:      "16px 18px",
          boxShadow:    "0 10px 30px rgba(0,0,0,0.25)",
        }}
      >
        {/* Header row */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
          <div>
            <p style={{ fontSize: 11, fontWeight: 700, color: "#FF9500", textTransform: "uppercase", letterSpacing: "0.06em", margin: 0 }}>
              Step {visiblePosition} of {visibleTotal}
            </p>
            <p style={{ fontSize: 16, fontWeight: 700, color: "#1f2937", margin: "2px 0 6px" }}>{activeStep.title}</p>
          </div>
          <button
            type="button"
            onClick={onFinish}
            style={{ background: "#f3f4f6", border: "none", borderRadius: "50%", width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
          >
            <X className="h-3.5 w-3.5 text-gray-500" />
          </button>
        </div>

        <p style={{ fontSize: 13, color: "#57534e", lineHeight: 1.55, margin: "0 0 14px" }}>{activeStep.body}</p>

        {/* Footer */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <button
            type="button"
            onClick={onFinish}
            style={{ fontSize: 13, color: "#9ca3af", background: "none", border: "none", cursor: "pointer", padding: "8px 4px" }}
          >
            Skip tour
          </button>
          <div style={{ display: "flex", gap: 8 }}>
            {hasPrev && (
              <button
                type="button"
                onClick={handlePrev}
                style={{ padding: "9px 16px", borderRadius: 10, background: "#f3f4f6", border: "1px solid #e5e7eb", fontSize: 13, fontWeight: 500, color: "#374151", cursor: "pointer" }}
              >
                Back
              </button>
            )}
            <button
              type="button"
              onClick={handleNext}
              style={{ padding: "9px 18px", borderRadius: 10, background: "linear-gradient(135deg,#FF9500,#FF5E00)", border: "none", fontSize: 13, fontWeight: 700, color: "#fff", cursor: "pointer" }}
            >
              {isLast ? "Done" : "Next"}
            </button>
          </div>
        </div>
      </motion.div>
    </>
  );
};

// ── FundWalletModal ────────────────────────────────────────────────────────────
const FundWalletModal = ({ accessToken, onClose, onSuccess }) => {
  const [fundAmount, setFundAmount]   = useState("");
  const [isLoading, setIsLoading]     = useState(false);
  const [error, setError]             = useState(null);
  const [fundAccount, setFundAccount] = useState(null);
  const [expired, setExpired]         = useState(false);
  const { copiedKey, copy }           = useCopy();

  const isValid = () => {
    const n = parseFloat(fundAmount);
    return n >= FUND_WALLET_MIN;
  };

  const handleGenerate = async () => {
    if (!isValid()) return;
    setIsLoading(true);
    setError(null);
    setFundAccount(null);
    setExpired(false);
    try {
      const data = await fundWalletAccount(accessToken, fundAmount);
      const level3     = data?.data?.data?.data ?? data?.data?.data ?? data?.data ?? data;
      const accountObj = level3?.data ?? level3;
      setFundAccount(accountObj);
    } catch {
      setError("Failed to generate account. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 flex items-end justify-center p-4 z-50"
      style={{ background: "rgba(0,0,0,0.5)", backdropFilter: "blur(10px)" }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ y: 100, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
        exit={{ y: 100, opacity: 0 }} transition={{ type: "spring", stiffness: 300, damping: 28 }}
        className="bg-white rounded-3xl w-full max-w-sm overflow-hidden"
        style={{ boxShadow: "0 -8px 40px rgba(0,0,0,0.18)" }}
      >
        <div className="px-5 pt-5 pb-4 border-b border-gray-50">
          <div className="w-10 h-1 rounded-full bg-gray-200 mx-auto mb-4" />
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl flex items-center justify-center" style={{ background: "rgba(255,149,0,0.1)" }}>
              <PlusCircle className="h-5 w-5" style={{ color: "#FF9500" }} />
            </div>
            <div>
              <h3 className="text-[17px] font-bold text-gray-900">Fund Wallet</h3>
              <p className="text-[12px] text-gray-400">Min ₦{fmt(FUND_WALLET_MIN)} via bank transfer</p>
            </div>
          </div>
        </div>

        <div className="px-5 py-4 space-y-4">
          <div className="bg-gray-50 rounded-2xl px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1">Amount to Fund</p>
            <div className="flex items-center gap-2">
              <span className="text-[22px] font-bold text-gray-300">₦</span>
              <input
                type="text"
                inputMode="numeric"
                value={fundAmount}
                onChange={(e) => {
                  const v = e.target.value.replace(/[^0-9]/g, "");
                  setFundAmount(v);
                  setError(null);
                  setFundAccount(null);
                  setExpired(false);
                }}
                placeholder="0"
                className="flex-1 text-[26px] font-bold text-gray-900 bg-transparent outline-none placeholder-gray-200"
              />
            </div>
            {fundAmount && !isValid() && (
              <p className="text-[11px] text-red-500 mt-1">Minimum amount is ₦{fmt(FUND_WALLET_MIN)}</p>
            )}
          </div>

          <div className="flex gap-2">
            {[500, 1000, 5000, 10000].map((preset) => (
              <motion.button
                key={preset}
                whileTap={{ scale: 0.94 }}
                onClick={() => { setFundAmount(String(preset)); setFundAccount(null); setExpired(false); setError(null); }}
                className="flex-1 py-2 rounded-xl text-[12px] font-semibold"
                style={{
                  background: fundAmount === String(preset) ? "rgba(255,149,0,0.12)" : "#f3f4f6",
                  color:      fundAmount === String(preset) ? "#FF9500" : "#6b7280",
                  border:     fundAmount === String(preset) ? "1px solid rgba(255,149,0,0.3)" : "1px solid transparent",
                }}
              >
                ₦{preset >= 1000 ? `${preset / 1000}k` : preset}
              </motion.button>
            ))}
          </div>

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="flex items-center gap-2 px-3 py-2.5 rounded-xl"
                style={{ background: "rgba(239,68,68,0.07)", border: "1px solid rgba(239,68,68,0.18)" }}
              >
                <AlertCircle className="h-4 w-4 text-red-500 flex-shrink-0" />
                <p className="text-[12px] text-red-600">{error}</p>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {fundAccount && !expired && (
              <motion.div
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl overflow-hidden"
                style={{ border: "1.5px solid rgba(255,149,0,0.2)", background: "rgba(255,149,0,0.03)" }}
              >
                <div className="px-3 pt-3">
                  <CountdownTimerBanner onExpire={() => setExpired(true)} />
                </div>
                <div className="px-4 py-2">
                  <InfoRow icon={Building2} iconBg="bg-orange-50" iconColor="text-[#FF9500]"
                    label="Bank" value={fundAccount.bankName || getBankName(fundAccount.bankCode) || "—"} />
                  <InfoRow icon={Hash} iconBg="bg-purple-50" iconColor="text-purple-600"
                    label="Account Number" value={fundAccount.accountNumber || "—"}
                    onCopy={() => copy(fundAccount.accountNumber, "fw-accnum")}
                    isCopied={copiedKey === "fw-accnum"} />
                  <InfoRow icon={User} iconBg="bg-blue-50" iconColor="text-blue-600"
                    label="Account Name" value={fundAccount.accountName || "—"} />
                  <InfoRow icon={Banknote} iconBg="bg-emerald-50" iconColor="text-emerald-600"
                    label="Transfer Exactly" value={`₦${fmt(fundAmount)}`}
                    onCopy={() => copy(String(fundAmount), "fw-amt")}
                    isCopied={copiedKey === "fw-amt"} />
                </div>
                <div className="px-4 pb-3">
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    onClick={() => copy(
                      `Bank: ${fundAccount.bankName || getBankName(fundAccount.bankCode)}\nAccount: ${fundAccount.accountNumber}\nName: ${fundAccount.accountName}\nAmount: ₦${fmt(fundAmount)}`,
                      "fw-all"
                    )}
                    className="w-full py-2.5 rounded-xl text-[12px] font-bold flex items-center justify-center gap-2"
                    style={{
                      background: copiedKey === "fw-all" ? "#d1fae5" : "#f3f4f6",
                      color:      copiedKey === "fw-all" ? "#065f46" : "#374151",
                    }}
                  >
                    {copiedKey === "fw-all"
                      ? <><Check className="h-3.5 w-3.5" />Copied!</>
                      : <><Copy className="h-3.5 w-3.5" />Copy All Details</>}
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {expired && (
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className="flex items-start gap-2 px-3 py-3 rounded-xl"
                style={{ background: "rgba(239,68,68,0.07)", border: "1px solid rgba(239,68,68,0.2)" }}
              >
                <XCircle className="h-4 w-4 text-red-500 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-[13px] font-bold text-red-700">Account Expired</p>
                  <p className="text-[11px] text-red-400 mt-0.5">Tap Generate Account below to get a fresh one.</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            whileTap={{ scale: isLoading || !isValid() ? 1 : 0.97 }}
            onClick={handleGenerate}
            disabled={isLoading || !isValid()}
            className="w-full py-3.5 rounded-2xl text-[15px] font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50"
            style={{
              background:  "linear-gradient(135deg,#FF9500,#FF5E00)",
              boxShadow:   isValid() && !isLoading ? "0 6px 20px rgba(255,149,0,0.38)" : "none",
            }}
          >
            {isLoading
              ? <><Loader2 className="h-5 w-5 animate-spin" />Generating…</>
              : fundAccount
              ? <><RefreshCw className="h-5 w-5" />Regenerate Account</>
              : <><Sparkles className="h-5 w-5" />Generate Account</>}
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={onClose}
            className="w-full py-3 rounded-2xl text-[14px] font-semibold text-gray-500 bg-gray-100"
          >
            Close
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
const TransferPage = () => {
  const [amount, setAmount]                     = useState("");
  const [transferType, setTransferType]         = useState("");
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showFundWallet, setShowFundWallet]     = useState(false);
  const [sliderPosition, setSliderPosition]     = useState("start");
  const [chargeData, setChargeData]             = useState(null);
  const [walletBalance, setWalletBalance]       = useState(0);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [paymentError, setPaymentError]         = useState(null);
  const [virtualAccount, setVirtualAccount]     = useState(null);
  const [transactionId, setTransactionId]       = useState(null);
  const [isGeneratingAccount, setIsGeneratingAccount] = useState(false);
  const [accountExpired, setAccountExpired]     = useState(false);
  const [showFeeInfo, setShowFeeInfo]           = useState(false);
  const [showTour, setShowTour]                 = useState(false);

  const [confirmStatus, setConfirmStatus]   = useState(CONFIRM.IDLE);
  const [confirmMessage, setConfirmMessage] = useState("");
  const [pollAttempt, setPollAttempt]       = useState(0);
  const pollTimerRef    = useRef(null);
  const isMountedRef    = useRef(true);

  const accountCardRef  = useRef(null);
  const transferSecRef  = useRef(null);
  const confirmCardRef  = useRef(null);

  const sliderControls  = useAnimation();
  const SLIDER_THRESHOLD = 0.5;
  const SLIDER_WIDTH     = 300;
  const router = useRouter();

  const { copiedKey, copy } = useCopy();
  const { data: accountData, error: accountError, request: generateAccount, errorDetail: accountErrorDetail } = useRequest();

  const accessToken     = useSelector((s) => s.user.accessToken);
  const isAuthenticated = useSelector((s) => s.user.isAuthenticated);
  const myUserData      = useSelector((s) => s.user.user);

  useEffect(() => {
    return () => { isMountedRef.current = false; clearTimeout(pollTimerRef.current); };
  }, []);

  function safeParse(input) {
    if (typeof input === "string") { try { return JSON.parse(input); } catch { return {}; } }
    return input || {};
  }

  useEffect(() => {
    if (myUserData?.user?.walletBalance) {
      try { const b = safeParse(myUserData.user.walletBalance); setWalletBalance(b.current || 0); }
      catch { setWalletBalance(0); }
    }
  }, [myUserData]);

  useEffect(() => { router.prefetch("orders"); });

  // ── Show spotlight tour once — but ONLY after merchant data is loaded ──────
  // This ensures the always-visible elements (wallet card, amount input) are
  // actually rendered before we start the tour.
  const { data: merchantData, isLoading: isMerchantLoading } = useQuery({
    queryKey: ["merchantInformation", accessToken],
    queryFn:  () => fetchMerchantInformation(accessToken),
    enabled:  !!accessToken && !!isAuthenticated && !!localStorage.getItem("selectedMerchantId"),
    retry: 3, retryDelay: 1000, refetchOnWindowFocus: false, staleTime: 60000, cacheTime: 300000,
  });

  const merchantInfo = merchantData?.data?.data || null;
  const range   = merchantInfo ? { min: merchantInfo.minAmount || 1000, max: merchantInfo.maxAmount || 5000 } : { min: 0, max: 0 };
  const merchant = merchantInfo ? merchantInfo.displayName || "Unknown" : "Loading...";

  useEffect(() => {
    // Only start tour after merchant info is resolved so the cards are in the DOM
    if (isMerchantLoading || !merchantInfo) return;
    if (typeof window === "undefined") return;
    const seen = localStorage.getItem("hasSeenTransferSpotlightTour") === "true";
    if (seen) return;
    const t = setTimeout(() => setShowTour(true), 800);
    return () => clearTimeout(t);
  }, [isMerchantLoading, merchantInfo]);

  const handleFinishTour = useCallback(() => {
    setShowTour(false);
    if (typeof window !== "undefined") localStorage.setItem("hasSeenTransferSpotlightTour", "true");
  }, []);

  const refreshWalletBalance = useCallback(async () => {
    const fresh = await fetchWalletBalance(accessToken);
    if (fresh === null) return;
    try {
      const parsed = typeof fresh === "string" ? JSON.parse(fresh) : fresh;
      setWalletBalance(Number(parsed?.current ?? parsed ?? 0));
    } catch { setWalletBalance(Number(fresh) || 0); }
  }, [accessToken]);

  // ── Charge ────────────────────────────────────────────────────────────────
  const { data: chargeSummaryData, isLoading: isChargeSummaryLoading, refetch: refetchChargeSummary } = useQuery({
    queryKey: ["chargeSummary", accessToken, amount],
    queryFn:  () => fetchChargeSummary(accessToken, amount),
    enabled: false, retry: 3, retryDelay: 1000, refetchOnWindowFocus: false,
  });

  useEffect(() => { if (chargeSummaryData?.data?.data) setChargeData(chargeSummaryData.data.data); }, [chargeSummaryData]);
  useEffect(() => { if (amount && isValidAmount(amount) && accessToken) refetchChargeSummary(); }, [amount, accessToken]);

  // ── Account generated ─────────────────────────────────────────────────────
  useEffect(() => {
    if (accountData?.data) {
      const level3     = accountData.data?.data?.data;
      const accountObj = level3?.data ?? level3;
      const txId       = level3?.transactionId
                      ?? accountObj?.externalReference
                      ?? accountObj?._id
                      ?? null;

      setVirtualAccount(accountObj);
      setTransactionId(txId);
      setIsGeneratingAccount(false);
      setConfirmStatus(CONFIRM.IDLE);
      setConfirmMessage("");
      setPollAttempt(0);
      setAccountExpired(false);
      clearTimeout(pollTimerRef.current);

      requestAnimationFrame(() => {
        setTimeout(() => {
          accountCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 80);
      });
    }
  }, [accountData]);

  useEffect(() => {
    if (accountError) { setIsGeneratingAccount(false); setPaymentError(accountErrorDetail || accountError); }
  }, [accountError, accountErrorDetail]);

  // ── Helpers ───────────────────────────────────────────────────────────────
  const isValidAmount   = (v) => { const n = parseFloat(v); return n >= range.min && n <= range.max; };

  const getServiceCharge  = () => chargeData?.serviceCharge ?? 0;
  const getMerchantCharge = () => chargeData?.merchantCharge ?? 0;
  const getGatewayCharge  = () => chargeData?.gatewayCharge ?? 0;
  const getDirectAmount   = () => chargeData?.totalAmount ?? 0;
  const getWalletAmount   = () => (chargeData?.totalAmount ?? 0) - getGatewayCharge();

  const getAmountToPay    = () => transferType === "wallet" ? getWalletAmount() : getDirectAmount();
  const hasSufficientBalance = () => !!chargeData && walletBalance >= getWalletAmount();

  // ── Scroll to confirm card ─────────────────────────────────────────────────
  useEffect(() => {
    if (confirmStatus !== CONFIRM.IDLE) {
      setTimeout(() => {
        confirmCardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 120);
    }
  }, [confirmStatus]);

  // ── Confirm / Poll ────────────────────────────────────────────────────────
  const callConfirmTransfer = useCallback(async (transactionId) => {
    const res = await fetch("/api/user", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiType: "confirmTransfer", accessToken, transactionId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      const details = err?.details ?? err?.message ?? "";
      const stillWaiting =
        res.status === 404 || res.status === 400 ||
        /payment not yet confirmed/i.test(details) || /not yet confirmed/i.test(details) ||
        /transaction not found/i.test(details) || /invalid request/i.test(err?.message ?? "");
      if (stillWaiting) return { pending: true };
      throw new Error(details || "Confirm failed");
    }
    const data = await res.json();
    return { pending: false, data };
  }, [accessToken]);

  const startPolling = useCallback((transactionId, attempt = 0) => {
    if (!isMountedRef.current) return;
    pollTimerRef.current = setTimeout(async () => {
      if (!isMountedRef.current) return;
      setPollAttempt(attempt + 1);
      try {
        const result = await callConfirmTransfer(transactionId);
        if (!isMountedRef.current) return;
        if (result.pending) {
          if (attempt + 1 < MAX_POLL_ATTEMPTS) startPolling(transactionId, attempt + 1);
          else { setConfirmStatus(CONFIRM.NOT_FOUND); setConfirmMessage("Your transfer hasn't reflected yet. Tap Check Again or wait a moment."); }
        } else {
          setConfirmStatus(CONFIRM.SUCCESS);
          setConfirmMessage("Transfer confirmed! Your order has been placed.");
          await refreshWalletBalance();
        }
      } catch (err) {
        if (!isMountedRef.current) return;
        setConfirmStatus(CONFIRM.ERROR);
        setConfirmMessage(getErrorMessage(err) || "Something went wrong. Please try again.");
      }
    }, attempt === 0 ? INITIAL_DELAY_MS : POLL_INTERVAL_MS);
  }, [callConfirmTransfer, refreshWalletBalance]);

  const handleConfirmDirectTransfer = () => {
    const txId = transactionId ?? virtualAccount?.transactionId ?? virtualAccount?.externalReference;
    if (!txId) { setPaymentError("No transaction reference. Generate an account first."); return; }
    if (confirmStatus === CONFIRM.CHECKING) return;
    clearTimeout(pollTimerRef.current);
    setConfirmStatus(CONFIRM.CHECKING);
    setConfirmMessage("");
    setPollAttempt(0);
    startPolling(txId, 0);
  };

  const handleCheckAgain = () => {
    const txId = transactionId ?? virtualAccount?.transactionId ?? virtualAccount?.externalReference;
    clearTimeout(pollTimerRef.current);
    setConfirmStatus(CONFIRM.CHECKING);
    setConfirmMessage("");
    setPollAttempt(0);
    startPolling(txId, 0);
  };

  const pollProgressLabel = () => {
    if (pollAttempt === 0) return "Waiting for your bank…";
    if (pollAttempt <= 3)  return "Checking payment status…";
    if (pollAttempt <= 8)  return `Still verifying · ${pollAttempt} of ${MAX_POLL_ATTEMPTS}`;
    return `Hang tight… (${pollAttempt}/${MAX_POLL_ATTEMPTS})`;
  };

  // ── UI handlers ───────────────────────────────────────────────────────────
  const handleTabChange = (tab) => router.push(`/${tab}`);

  const handleAmountChange = (e) => {
    const value = e.target.value.replace(/[^0-9]/g, "");
    setAmount(value);
    setChargeData(null); setPaymentError(null); setVirtualAccount(null);
    setConfirmStatus(CONFIRM.IDLE); setConfirmMessage(""); setAccountExpired(false);
    clearTimeout(pollTimerRef.current);
  };

  const handleViewOrder = () => router.push("/orders");

  const handleGenerateAccount = async () => {
    if (!accessToken || !amount || !chargeData) return;
    setIsGeneratingAccount(true); setPaymentError(null);
    setConfirmStatus(CONFIRM.IDLE); setVirtualAccount(null); setAccountExpired(false);
    clearTimeout(pollTimerRef.current);
    const selectedMerchantId = localStorage.getItem("selectedMerchantId");
    try {
      await generateAccount("/api/user", "POST", {
        accessToken, apiType: "generateAccountVirtual",
        type: "order", orderAmount: Number(amount),
        userId2: selectedMerchantId,
        amount: getDirectAmount(),
      });
    } catch { setIsGeneratingAccount(false); setPaymentError("Failed to generate account. Please try again."); }
  };

  const handleSelectTransferType = (type) => {
    setTransferType(type);
    setConfirmStatus(CONFIRM.IDLE);
    clearTimeout(pollTimerRef.current);
    setTimeout(() => {
      transferSecRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 100);
  };

  // ── Slider ────────────────────────────────────────────────────────────────
  const handleSliderDrag = (_, info) => { sliderControls.set({ x: info.offset.x }); };

  const handlePaymentProcess = async () => {
    if (transferType !== "wallet" || !chargeData) return true;
    if (!hasSufficientBalance()) {
      setPaymentError(`Insufficient balance. Need ₦${fmt(getWalletAmount())} but have ₦${fmt(walletBalance)}`);
      return false;
    }
    setIsProcessingPayment(true); setPaymentError(null);
    try {
      const selectedMerchantId = localStorage.getItem("selectedMerchantId");
      const userId = myUserData?.user?.id || myUserData?.user?.userId;
      const r = await makeOrderPayment(accessToken, userId, selectedMerchantId, getWalletAmount(), Number(amount));
      if (r?.success || r?.data) { await refreshWalletBalance(); return true; }
      setPaymentError(r?.details || "Payment failed. Please try again."); return false;
    } catch { setPaymentError("Payment failed. Please try again."); return false; }
    finally { setIsProcessingPayment(false); }
  };

  const handleDragEnd = async (_, info) => {
    const progress = info.offset.x / SLIDER_WIDTH;
    if (progress >= SLIDER_THRESHOLD) {
      const ok = await handlePaymentProcess();
      if (ok) { sliderControls.start({ x: SLIDER_WIDTH, transition: { duration: 0.2 } }); setSliderPosition("end"); setShowSuccessModal(true); }
      else     { sliderControls.start({ x: 0,          transition: { duration: 0.2 } }); setSliderPosition("start"); }
    } else {
      sliderControls.start({ x: 0, transition: { duration: 0.2 } }); setSliderPosition("start");
    }
  };

  useEffect(() => { sliderControls.start({ x: 0 }); setSliderPosition("start"); }, [transferType, sliderControls]);

  const isChecking = confirmStatus === CONFIRM.CHECKING;

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <ProtectedRoute>
      <div
        className="flex flex-col min-h-screen"
        style={{ background: "#f2f2f7", fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', sans-serif" }}
      >

        {/* ── iOS Nav Bar ── */}
        <div
          id="tour-back"
          className="fixed top-0 left-0 right-0 z-20"
          style={{
            background: "rgba(255,255,255,0.88)",
            backdropFilter: "blur(24px)",
            WebkitBackdropFilter: "blur(24px)",
            borderBottom: "0.5px solid rgba(0,0,0,0.1)",
          }}
        >
          <div className="flex items-center justify-between px-4 pt-2 pb-3">
            <motion.button whileTap={{ scale: 0.88 }} onClick={() => {
              const from = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("from") : null;
              handleTabChange(from === "specialWithdrawal" ? "specialWithdrawal" : "p2p");
            }}
              className="flex items-center gap-1" style={{ color: "#FF9500" }}>
              <ArrowLeft className="h-5 w-5" />
              <span className="text-[17px]">Back</span>
            </motion.button>
            <h1 className="text-[17px] font-semibold text-gray-900">Transfer</h1>
            <motion.button whileTap={{ scale: 0.88 }} onClick={refreshWalletBalance}
              className="w-8 h-8 rounded-full flex items-center justify-center"
              style={{ background: "rgba(255,149,0,0.12)" }}>
              <RefreshCw className="h-4 w-4" style={{ color: "#FF9500" }} />
            </motion.button>
          </div>
        </div>

        {/* ── Body ── */}
        <div className="flex-1 overflow-y-auto pt-[60px] pb-36 space-y-3 px-4">

          {isMerchantLoading && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              className="mt-8 flex flex-col items-center gap-2 py-14">
              <Loader2 className="h-7 w-7 animate-spin" style={{ color: "#FF9500" }} />
              <p className="text-[13px] text-gray-400">Loading merchant info…</p>
            </motion.div>
          )}

          {!isMerchantLoading && (
            <>
              {/* ── Wallet Balance Card ── */}
              <motion.div
                id="tour-wallet"
                initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 }}
                className="mt-3 rounded-3xl overflow-hidden"
                style={{ background: "linear-gradient(135deg,#FF9500 0%,#FF5E00 100%)", boxShadow: "0 10px 36px rgba(255,149,0,0.38)" }}
              >
                <div className="px-5 pt-5 pb-4">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-orange-100 mb-1">Wallet Balance</p>
                  <div className="flex items-baseline gap-1 mb-1">
                    <span className="text-[14px] text-orange-200 font-medium">₦</span>
                    <span className="text-[36px] font-bold text-white leading-none tracking-tight">{fmt(walletBalance)}</span>
                  </div>

                  {merchantInfo && (
                    <>
                      <div className="flex items-center gap-2 mb-3">
                        <div className="flex-1 h-px bg-white/20" />
                        <p className="text-[11px] text-orange-200 font-semibold">{merchant}</p>
                        <div className="flex-1 h-px bg-white/20" />
                      </div>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-[10px] text-orange-200 uppercase tracking-wider">Min</p>
                          <p className="text-[15px] font-bold text-white">₦{fmt(range.min)}</p>
                        </div>
                        <div className="flex items-center gap-1 flex-1 mx-4">
                          {[...Array(4)].map((_, i) => <div key={i} className="flex-1 h-0.5 rounded-full bg-white/30" />)}
                          <ArrowRight className="h-3 w-3 text-orange-200 flex-shrink-0" />
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] text-orange-200 uppercase tracking-wider">Max</p>
                          <p className="text-[15px] font-bold text-white">₦{fmt(range.max)}</p>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </motion.div>

              {/* ── Amount Input ── */}
              {merchantInfo && (
                <motion.div
                  id="tour-amount"
                  initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}
                  className="bg-white rounded-3xl overflow-hidden"
                  style={{ boxShadow: "0 2px 16px rgba(0,0,0,0.06)" }}
                >
                  <div className="px-5 pt-5 pb-2">
                    <p className="text-[11px] font-bold uppercase tracking-widest text-gray-400 mb-3">Amount</p>
                    <div className="flex items-center gap-2">
                      <span className="text-[30px] font-bold text-gray-200">₦</span>
                      <input
                        type="text" inputMode="numeric" value={amount}
                        onChange={handleAmountChange} placeholder="0"
                        className="flex-1 text-[34px] font-bold text-gray-900 bg-transparent outline-none placeholder-gray-200"
                      />
                      {isChargeSummaryLoading && amount && isValidAmount(amount) && (
                        <Loader2 className="h-5 w-5 animate-spin flex-shrink-0" style={{ color: "#FF9500" }} />
                      )}
                    </div>
                    {amount && !isValidAmount(amount) && (
                      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-[12px] text-red-500 mt-1.5">
                        Enter between ₦{fmt(range.min)} – ₦{fmt(range.max)}
                      </motion.p>
                    )}
                  </div>

                  <AnimatePresence>
                    {chargeData && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28 }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 pb-4">
                          <div className="h-px bg-gray-100 my-3" />
                          <div className="space-y-2">
                            <div className="flex justify-between">
                              <span className="text-[13px] text-gray-400">Order amount</span>
                              <span className="text-[13px] text-gray-600 font-medium">₦{fmt(amount)}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[13px] text-gray-400">Service fee</span>
                              <span className="text-[13px] text-gray-600 font-medium">₦{fmt(getServiceCharge())}</span>
                            </div>
                            {getMerchantCharge() > 0 && (
                              <div className="flex justify-between">
                                <span className="text-[13px] text-gray-400">Merchant fee</span>
                                <span className="text-[13px] text-gray-600 font-medium">₦{fmt(getMerchantCharge())}</span>
                              </div>
                            )}

                            {transferType === "direct" && getGatewayCharge() > 0 && (
                              <div className="flex justify-between items-center">
                                <div className="flex items-center gap-1">
                                  <span className="text-[13px] text-gray-400">Bank transfer fee</span>
                                  <motion.button whileTap={{ scale: 0.9 }} onClick={() => setShowFeeInfo((p) => !p)}>
                                    <Info className="h-3.5 w-3.5 text-gray-300" />
                                  </motion.button>
                                </div>
                                <span className="text-[13px] text-gray-600 font-medium">₦{fmt(getGatewayCharge())}</span>
                              </div>
                            )}

                            <AnimatePresence>
                              {showFeeInfo && transferType === "direct" && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }} className="overflow-hidden"
                                >
                                  <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl"
                                    style={{ background: "rgba(255,149,0,0.06)", border: "1px solid rgba(255,149,0,0.15)" }}>
                                    <Info className="h-3.5 w-3.5 text-orange-400 flex-shrink-0 mt-0.5" />
                                    <p className="text-[11px] text-orange-700 leading-relaxed">
                                      This is charged by the bank/payment processor for processing your bank transfer. Choose <span className="font-bold">Wallet Pay</span> to skip it entirely.
                                    </p>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>

                            {!transferType && getGatewayCharge() > 0 && (
                              <div className="flex items-center gap-1.5 pt-0.5">
                                <Sparkles className="h-3 w-3 text-emerald-500" />
                                <p className="text-[11px] text-emerald-600 font-medium">
                                  Pay with wallet to save ₦{fmt(getGatewayCharge())} in bank fees
                                </p>
                              </div>
                            )}

                            <div className="h-px bg-gray-100" />
                            <div className="flex justify-between items-center">
                              <span className="text-[14px] font-semibold text-gray-700">
                                {transferType === "wallet" ? "Wallet deduction" : "You pay"}
                              </span>
                              <span className="text-[17px] font-bold text-gray-900">
                                ₦{fmt(getAmountToPay())}
                              </span>
                            </div>

                            {transferType === "wallet" && (
                              <div className="flex items-center gap-1.5">
                                <Sparkles className="h-3 w-3 text-emerald-500" />
                                <p className="text-[11px] text-emerald-600 font-medium">
                                  Bank transfer fee (₦{fmt(getGatewayCharge())}) waived for wallet!
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}

              {/* ── Payment Method Picker ── */}
              <AnimatePresence>
                {amount && isValidAmount(amount) && chargeData && (
                  <motion.div id="tour-payment" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                    <p className="text-[11px] font-bold uppercase tracking-widest text-gray-400 mb-2 px-1">Payment Method</p>
                    <div className="grid grid-cols-2 gap-3">

                      <motion.button
                        whileTap={{ scale: 0.96 }}
                        onClick={() => { handleSelectTransferType("direct"); setShowFeeInfo(false); }}
                        className="relative p-4 rounded-3xl text-left overflow-hidden"
                        style={{
                          background:  transferType === "direct" ? "linear-gradient(135deg,#FF9500,#FF5E00)" : "white",
                          boxShadow:   transferType === "direct" ? "0 8px 24px rgba(255,149,0,0.38)" : "0 2px 12px rgba(0,0,0,0.06)",
                        }}
                      >
                        <div className={`w-9 h-9 rounded-2xl flex items-center justify-center mb-2.5 ${transferType === "direct" ? "bg-white/20" : "bg-orange-50"}`}>
                          <Building2 className={`h-4 w-4 ${transferType === "direct" ? "text-white" : "text-[#FF9500]"}`} />
                        </div>
                        <p className={`text-[14px] font-semibold ${transferType === "direct" ? "text-white" : "text-gray-800"}`}>Bank Transfer</p>
                        <p className={`text-[11px] mt-0.5 ${transferType === "direct" ? "text-orange-100" : "text-gray-400"}`}>₦{fmt(getDirectAmount())}</p>
                        {getGatewayCharge() > 0 && (
                          <p className={`text-[10px] mt-0.5 ${transferType === "direct" ? "text-orange-200" : "text-gray-400"}`}>
                            incl. ₦{fmt(getGatewayCharge())} bank fee
                          </p>
                        )}
                        {transferType === "direct" && (
                          <div className="absolute top-3 right-3 w-5 h-5 rounded-full bg-white/30 flex items-center justify-center">
                            <Check className="h-3 w-3 text-white" />
                          </div>
                        )}
                      </motion.button>

                      <motion.button
                        whileTap={{ scale: hasSufficientBalance() ? 0.96 : 1 }}
                        onClick={() => hasSufficientBalance() && handleSelectTransferType("wallet")}
                        disabled={!hasSufficientBalance()}
                        className="relative p-4 rounded-3xl text-left overflow-hidden"
                        style={{
                          background: transferType === "wallet" ? "linear-gradient(135deg,#059669,#10b981)" : "white",
                          boxShadow:  transferType === "wallet" ? "0 8px 24px rgba(16,185,129,0.3)" : "0 2px 12px rgba(0,0,0,0.06)",
                          opacity:    !hasSufficientBalance() ? 0.45 : 1,
                        }}
                      >
                        <div className={`w-9 h-9 rounded-2xl flex items-center justify-center mb-2.5 ${transferType === "wallet" ? "bg-white/20" : "bg-emerald-50"}`}>
                          <Wallet className={`h-4 w-4 ${transferType === "wallet" ? "text-white" : "text-emerald-600"}`} />
                        </div>
                        <p className={`text-[14px] font-semibold ${transferType === "wallet" ? "text-white" : "text-gray-800"}`}>Wallet Pay</p>
                        <p className={`text-[11px] mt-0.5 ${transferType === "wallet" ? "text-green-100" : "text-emerald-600"}`}>₦{fmt(getWalletAmount())}</p>
                        {!hasSufficientBalance() && (
                          <div>
                            <p className="text-[10px] text-red-400 font-medium mt-0.5">Low balance</p>
                            <motion.button
                              whileTap={{ scale: 0.95 }}
                              onClick={(e) => { e.stopPropagation(); setShowFundWallet(true); }}
                              className="mt-1.5 flex items-center gap-1 px-2 py-1 rounded-lg"
                              style={{ background: "rgba(255,149,0,0.12)" }}
                            >
                              <PlusCircle className="h-3 w-3" style={{ color: "#FF9500" }} />
                              <span className="text-[10px] font-bold" style={{ color: "#FF9500" }}>Fund Wallet</span>
                            </motion.button>
                          </div>
                        )}
                        {transferType === "wallet" && (
                          <div className="absolute top-3 right-3 w-5 h-5 rounded-full bg-white/30 flex items-center justify-center">
                            <Check className="h-3 w-3 text-white" />
                          </div>
                        )}
                        {hasSufficientBalance() && transferType !== "wallet" && (
                          <div className="absolute top-2.5 right-2.5 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-100">
                            <Sparkles className="h-2.5 w-2.5 text-emerald-600" />
                            <span className="text-[10px] font-bold text-emerald-700">No fee</span>
                          </div>
                        )}
                      </motion.button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {paymentError && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                    className="flex items-center gap-3 px-4 py-3 rounded-2xl"
                    style={{ background: "rgba(239,68,68,0.07)", border: "1px solid rgba(239,68,68,0.18)" }}
                  >
                    <AlertCircle className="h-4 w-4 text-red-500 flex-shrink-0" />
                    <p className="text-[13px] text-red-600 font-medium">{paymentError}</p>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* ══════════════ Transfer Detail Sections ══════════════ */}
              <div ref={transferSecRef} className="scroll-mt-4 space-y-3">

                {/* ── DIRECT TRANSFER ── */}
                <AnimatePresence>
                  {transferType === "direct" && merchantInfo && (
                    <motion.div
                      key="direct-section"
                      initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                      className="space-y-3"
                    >
                      <div
                        id="tour-account"
                        ref={accountCardRef}
                        className="bg-white rounded-3xl overflow-hidden scroll-mt-4"
                        style={{ boxShadow: "0 2px 20px rgba(0,0,0,0.06)" }}
                      >
                        <div className="px-5 pt-4 pb-3 border-b border-gray-50">
                          <div className="flex items-center justify-between mb-1">
                            <p className="text-[14px] font-semibold text-gray-800">Account Details</p>
                            <motion.button
                              whileTap={{ scale: isGeneratingAccount || isChecking ? 1 : 0.93 }}
                              onClick={handleGenerateAccount}
                              disabled={isGeneratingAccount || isChecking}
                              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[13px] font-bold disabled:opacity-50 transition-all"
                              style={{
                                background: virtualAccount ? "rgba(255,149,0,0.10)" : "linear-gradient(135deg,#FF9500,#FF5E00)",
                                color:      virtualAccount ? "#FF9500" : "#fff",
                                boxShadow:  virtualAccount ? "none" : "0 4px 14px rgba(255,149,0,0.40)",
                              }}
                            >
                              {isGeneratingAccount ? (
                                <><Loader2 className="h-3.5 w-3.5 animate-spin" />Generating…</>
                              ) : virtualAccount ? (
                                <><RefreshCw className="h-3.5 w-3.5" />Regenerate</>
                              ) : (
                                <><Sparkles className="h-3.5 w-3.5" />Generate Account</>
                              )}
                            </motion.button>
                          </div>
                          {!virtualAccount && !isGeneratingAccount && (
                            <p className="text-[11px] text-gray-400">
                              Tap <span className="font-semibold text-[#FF9500]">Generate Account</span> to get your bank details
                            </p>
                          )}
                        </div>

                        <AnimatePresence>
                          {virtualAccount && !accountExpired && (
                            <motion.div
                              key="countdown-banner"
                              initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }}
                              className="overflow-hidden px-4 pt-3"
                            >
                              <CountdownTimerBanner onExpire={() => setAccountExpired(true)} />
                            </motion.div>
                          )}
                        </AnimatePresence>

                        <AnimatePresence>
                          {accountExpired && (
                            <motion.div
                              key="expired-banner"
                              initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
                              className="mx-4 mt-3 flex items-start gap-3 p-3.5 rounded-2xl"
                              style={{ background: "rgba(239,68,68,0.07)", border: "1px solid rgba(239,68,68,0.2)" }}
                            >
                              <XCircle className="h-4 w-4 text-red-500 flex-shrink-0 mt-0.5" />
                              <div>
                                <p className="text-[13px] font-bold text-red-700">Account Expired</p>
                                <p className="text-[11px] text-red-400 mt-0.5">
                                  This account is no longer valid. Tap <span className="font-semibold">Regenerate</span> above.
                                </p>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>

                        <AnimatePresence mode="wait">
                          {isGeneratingAccount ? (
                            <motion.div key="gen-loading"
                              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                              className="px-5 py-10 flex flex-col items-center gap-2.5"
                            >
                              <div className="w-12 h-12 rounded-2xl flex items-center justify-center"
                                style={{ background: "rgba(255,149,0,0.1)" }}>
                                <Loader2 className="h-6 w-6 animate-spin" style={{ color: "#FF9500" }} />
                              </div>
                              <p className="text-[13px] text-gray-400">Generating account…</p>
                            </motion.div>
                          ) : virtualAccount ? (
                            <motion.div key="account-details"
                              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                              className="px-5 pt-3 pb-3"
                            >
                              <InfoRow icon={Building2} iconBg="bg-orange-50" iconColor="text-[#FF9500]"
                                label="Bank Name" value={virtualAccount.bankName || getBankName(virtualAccount.bankCode) || "—"} />
                              <InfoRow icon={Hash} iconBg="bg-purple-50" iconColor="text-purple-600"
                                label="Account Number" value={virtualAccount.accountNumber || "—"}
                                onCopy={() => copy(virtualAccount.accountNumber, "accnum")}
                                isCopied={copiedKey === "accnum"} />
                              <InfoRow icon={User} iconBg="bg-blue-50" iconColor="text-blue-600"
                                label="Account Name" value={virtualAccount.accountName || "—"} />
                              <InfoRow icon={Banknote} iconBg="bg-emerald-50" iconColor="text-emerald-600"
                                label="Transfer Exactly" value={`₦${fmt(getDirectAmount())}`}
                                onCopy={() => copy(String(getDirectAmount()), "amt")}
                                isCopied={copiedKey === "amt"} />

                              <div className="pt-2 pb-1">
                                <motion.button
                                  whileTap={{ scale: 0.97 }}
                                  onClick={() => copy(
                                    `Bank: ${virtualAccount.bankName || getBankName(virtualAccount.bankCode)}\nAccount: ${virtualAccount.accountNumber}\nName: ${virtualAccount.accountName}\nAmount: ₦${fmt(getDirectAmount())}`,
                                    "all"
                                  )}
                                  className="w-full py-3 rounded-2xl text-[13px] font-bold flex items-center justify-center gap-2"
                                  style={{
                                    background: copiedKey === "all" ? "#d1fae5" : "#f9f9f9",
                                    color:      copiedKey === "all" ? "#065f46" : "#374151",
                                    border:     `1px solid ${copiedKey === "all" ? "#6ee7b7" : "#e5e7eb"}`,
                                  }}
                                >
                                  {copiedKey === "all"
                                    ? <><Check className="h-4 w-4" />Copied all details!</>
                                    : <><Copy className="h-4 w-4" />Copy All Details</>}
                                </motion.button>
                              </div>

                              <div
                                className="flex items-start gap-2.5 px-3.5 py-3 rounded-2xl mt-2 mb-1"
                                style={{ background: "rgba(255,149,0,0.06)", border: "1px solid rgba(255,149,0,0.16)" }}
                              >
                                <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" style={{ color: "#FF9500" }} />
                                <div>
                                  <p className="text-[12px] font-bold text-orange-800">
                                    Transfer exactly ₦{fmt(getDirectAmount())}
                                  </p>
                                  <p className="text-[11px] text-orange-600 mt-0.5">
                                    Single-use account. Other amounts go to your wallet.
                                  </p>
                                </div>
                              </div>

                              {(virtualAccount.reference || virtualAccount.externalReference) && (
                                <div className="flex items-center gap-1.5 pt-2 pb-1">
                                  <Shield className="h-3 w-3 text-gray-300" />
                                  <p className="text-[10px] text-gray-300">
                                    Ref: {virtualAccount.reference || virtualAccount.externalReference}
                                  </p>
                                </div>
                              )}
                            </motion.div>
                          ) : (
                            <motion.div key="empty-state"
                              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                              className="px-5 py-10 flex flex-col items-center gap-3"
                            >
                              <div className="w-14 h-14 rounded-3xl flex items-center justify-center"
                                style={{ background: "rgba(255,149,0,0.10)" }}>
                                <Building2 className="h-7 w-7" style={{ color: "#FF9500" }} />
                              </div>
                              <div className="text-center">
                                <p className="text-[14px] font-semibold text-gray-700">No account yet</p>
                                <p className="text-[12px] text-gray-400 mt-1">
                                  Tap <span className="font-bold text-[#FF9500]">Generate Account</span> above to receive your unique bank details
                                </p>
                              </div>
                              <motion.div
                                animate={{ y: [0, -5, 0] }}
                                transition={{ repeat: Infinity, duration: 1.4, ease: "easeInOut" }}
                                className="flex flex-col items-center gap-0.5"
                              >
                                <div className="w-px h-5 rounded-full" style={{ background: "#FF9500", opacity: 0.35 }} />
                                <div style={{ width: 0, height: 0, borderLeft: "5px solid transparent", borderRight: "5px solid transparent", borderBottom: "7px solid rgba(255,149,0,0.35)" }} />
                              </motion.div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>

                      {/* ── Confirm Status Card ── */}
                      <AnimatePresence>
                        {virtualAccount && confirmStatus !== CONFIRM.IDLE && (
                          <motion.div
                            key="confirm-card"
                            ref={confirmCardRef}
                            initial={{ opacity: 0, y: 12, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0 }}
                            className="rounded-3xl overflow-hidden bg-white scroll-mt-4"
                            style={{
                              boxShadow: "0 2px 20px rgba(0,0,0,0.06)",
                              border:
                                confirmStatus === CONFIRM.SUCCESS   ? "1.5px solid #6ee7b7" :
                                confirmStatus === CONFIRM.ERROR     ? "1.5px solid #fca5a5" :
                                confirmStatus === CONFIRM.NOT_FOUND ? "1.5px solid #fde68a" :
                                                                       "1px solid rgba(255,149,0,0.2)",
                            }}
                          >
                            {confirmStatus === CONFIRM.CHECKING && (
                              <div className="p-5">
                                <div className="flex items-center gap-4 mb-3">
                                  <div className="w-11 h-11 rounded-2xl bg-orange-50 flex items-center justify-center">
                                    <Loader2 className="h-5 w-5 animate-spin" style={{ color: "#FF9500" }} />
                                  </div>
                                  <div>
                                    <p className="text-[14px] font-bold text-gray-800">Confirming Transfer</p>
                                    <p className="text-[12px] text-gray-400 mt-0.5">{pollProgressLabel()}</p>
                                  </div>
                                </div>
                                <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
                                  <motion.div className="h-full rounded-full"
                                    style={{ background: "linear-gradient(90deg,#FF9500,#FF5E00)" }}
                                    initial={{ width: "5%" }}
                                    animate={{ width: `${Math.min(100, ((pollAttempt + 1) / MAX_POLL_ATTEMPTS) * 100)}%` }}
                                    transition={{ duration: 0.5, ease: "easeOut" }}
                                  />
                                </div>
                                <p className="text-[10px] text-gray-300 mt-1.5 text-center">
                                  Checking for up to 4 minutes · bank updates can take time
                                </p>
                              </div>
                            )}

                            {confirmStatus === CONFIRM.SUCCESS && (
                              <div className="p-6 text-center">
                                <motion.div
                                  initial={{ scale: 0 }} animate={{ scale: 1 }}
                                  transition={{ type: "spring", stiffness: 300, damping: 18 }}
                                  className="w-16 h-16 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-3"
                                >
                                  <CheckCircle2 className="h-8 w-8 text-emerald-500" />
                                </motion.div>
                                <p className="text-[20px] font-bold text-gray-900 mb-1">Order Placed! 🎉</p>
                                <p className="text-[13px] text-gray-400 mb-5">{confirmMessage}</p>
                                <motion.button whileTap={{ scale: 0.96 }} onClick={handleViewOrder}
                                  className="px-6 py-2.5 rounded-2xl text-[14px] font-semibold text-white flex items-center gap-2 mx-auto"
                                  style={{ background: "linear-gradient(135deg,#059669,#10b981)" }}>
                                  <Eye className="h-4 w-4" /> View Order
                                </motion.button>
                              </div>
                            )}

                            {confirmStatus === CONFIRM.NOT_FOUND && (
                              <div className="p-5 flex items-start gap-3">
                                <div className="w-10 h-10 rounded-2xl bg-amber-50 flex items-center justify-center flex-shrink-0">
                                  <HelpCircle className="h-5 w-5 text-amber-500" />
                                </div>
                                <div className="flex-1">
                                  <p className="text-[14px] font-bold text-gray-800 mb-0.5">Not Found Yet</p>
                                  <p className="text-[12px] text-gray-400 leading-relaxed">{confirmMessage}</p>
                                  <motion.button whileTap={{ scale: 0.94 }} onClick={handleCheckAgain}
                                    className="mt-3 flex items-center gap-1.5 px-3 py-2 rounded-xl text-[12px] font-semibold"
                                    style={{ background: "rgba(255,149,0,0.1)", color: "#FF9500" }}>
                                    <RefreshCw className="h-3.5 w-3.5" /> Check Again
                                  </motion.button>
                                </div>
                              </div>
                            )}

                            {confirmStatus === CONFIRM.ERROR && (
                              <div className="p-5 flex items-start gap-3">
                                <div className="w-10 h-10 rounded-2xl bg-red-50 flex items-center justify-center flex-shrink-0">
                                  <XCircle className="h-5 w-5 text-red-500" />
                                </div>
                                <div className="flex-1">
                                  <p className="text-[14px] font-bold text-red-700 mb-0.5">Confirmation Failed</p>
                                  <p className="text-[12px] text-red-400 leading-relaxed">{confirmMessage}</p>
                                  <motion.button whileTap={{ scale: 0.94 }} onClick={handleCheckAgain}
                                    className="mt-3 flex items-center gap-1.5 px-3 py-2 rounded-xl text-[12px] font-semibold"
                                    style={{ background: "rgba(239,68,68,0.1)", color: "#dc2626" }}>
                                    <RefreshCw className="h-3.5 w-3.5" /> Try Again
                                  </motion.button>
                                </div>
                              </div>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* ── WALLET FLOW ── */}
                <AnimatePresence>
                  {transferType === "wallet" && chargeData && (
                    <motion.div
                      key="wallet-section"
                      initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                      className="bg-white rounded-3xl overflow-hidden"
                      style={{ boxShadow: "0 2px 20px rgba(0,0,0,0.06)" }}
                    >
                      <div className="p-5">
                        <div
                          className="flex items-center gap-3 p-4 rounded-2xl"
                          style={{
                            background: hasSufficientBalance() ? "rgba(16,185,129,0.07)" : "rgba(239,68,68,0.07)",
                            border: `1px solid ${hasSufficientBalance() ? "rgba(16,185,129,0.2)" : "rgba(239,68,68,0.2)"}`,
                          }}
                        >
                          <div className={`w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0 ${hasSufficientBalance() ? "bg-emerald-100" : "bg-red-100"}`}>
                            {hasSufficientBalance()
                              ? <Check className="h-5 w-5 text-emerald-600" />
                              : <XCircle className="h-5 w-5 text-red-500" />}
                          </div>
                          <div className="flex-1">
                            <p className={`text-[14px] font-semibold ${hasSufficientBalance() ? "text-emerald-800" : "text-red-700"}`}>
                              {hasSufficientBalance() ? "Sufficient Balance" : "Insufficient Balance"}
                            </p>
                            <p className={`text-[12px] mt-0.5 ${hasSufficientBalance() ? "text-emerald-600" : "text-red-500"}`}>
                              Balance: ₦{fmt(walletBalance)}
                              {!hasSufficientBalance() && ` · Need ₦${fmt(getWalletAmount())}`}
                            </p>
                            {!hasSufficientBalance() && (
                              <motion.button
                                whileTap={{ scale: 0.95 }}
                                onClick={() => setShowFundWallet(true)}
                                className="mt-2 flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-semibold text-white"
                                style={{ background: "linear-gradient(135deg,#FF9500,#FF5E00)" }}
                              >
                                <PlusCircle className="h-3.5 w-3.5" /> Fund Wallet
                              </motion.button>
                            )}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </>
          )}
        </div>

        {/* ── Fixed Footer ── */}
        <AnimatePresence>
          {transferType && (
            <motion.div
              id="tour-footer"
              initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 90, opacity: 0 }}
              className="fixed bottom-0 left-0 right-0 px-4 pb-7 pt-3"
              style={{
                background: "rgba(242,242,247,0.94)",
                backdropFilter: "blur(24px)",
                WebkitBackdropFilter: "blur(24px)",
                borderTop: "0.5px solid rgba(0,0,0,0.08)",
              }}
            >
              {transferType === "direct" && virtualAccount && confirmStatus !== CONFIRM.SUCCESS && !accountExpired && (
                <motion.button
                  whileTap={{ scale: isChecking ? 1 : 0.97 }}
                  onClick={handleConfirmDirectTransfer}
                  disabled={isChecking}
                  className="w-full py-4 rounded-2xl font-bold text-[16px] flex items-center justify-center gap-2 disabled:cursor-not-allowed"
                  style={{
                    background: isChecking ? "rgba(255,149,0,0.1)" : "linear-gradient(135deg,#059669 0%,#10b981 100%)",
                    color:      isChecking ? "#FF9500" : "#fff",
                    boxShadow:  isChecking ? "none" : "0 6px 24px rgba(16,185,129,0.38)",
                  }}
                >
                  {isChecking
                    ? <><Loader2 className="h-5 w-5 animate-spin" /><span>Checking…</span></>
                    : <><BadgeCheck className="h-5 w-5" />I have Sent the Money</>}
                </motion.button>
              )}

              {transferType === "direct" && virtualAccount && accountExpired && (
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  onClick={handleGenerateAccount}
                  disabled={isGeneratingAccount}
                  className="w-full py-4 rounded-2xl font-bold text-[16px] text-white flex items-center justify-center gap-2"
                  style={{ background: "linear-gradient(135deg,#FF9500,#FF5E00)", boxShadow: "0 6px 24px rgba(255,149,0,0.38)" }}
                >
                  {isGeneratingAccount
                    ? <><Loader2 className="h-5 w-5 animate-spin" />Generating…</>
                    : <><RefreshCw className="h-5 w-5" />Generate New Account</>}
                </motion.button>
              )}

              {transferType === "direct" && !virtualAccount && !isGeneratingAccount && (
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  onClick={handleGenerateAccount}
                  className="w-full py-4 rounded-2xl font-bold text-[16px] text-white flex items-center justify-center gap-2"
                  style={{ background: "linear-gradient(135deg,#FF9500,#FF5E00)", boxShadow: "0 6px 24px rgba(255,149,0,0.38)" }}
                >
                  <Sparkles className="h-5 w-5" />Generate Account to Continue
                </motion.button>
              )}

              {transferType === "direct" && !virtualAccount && isGeneratingAccount && (
                <div className="w-full py-4 rounded-2xl flex items-center justify-center gap-2"
                  style={{ background: "rgba(255,149,0,0.1)" }}>
                  <Loader2 className="h-5 w-5 animate-spin" style={{ color: "#FF9500" }} />
                  <span className="text-[15px] font-semibold" style={{ color: "#FF9500" }}>Generating your account…</span>
                </div>
              )}

              {transferType === "direct" && confirmStatus === CONFIRM.SUCCESS && (
                <motion.button whileTap={{ scale: 0.97 }} onClick={handleViewOrder}
                  className="w-full py-4 rounded-2xl font-bold text-[16px] text-white flex items-center justify-center gap-2"
                  style={{ background: "linear-gradient(135deg,#059669,#10b981)", boxShadow: "0 6px 24px rgba(16,185,129,0.38)" }}>
                  <Eye className="h-5 w-5" /> View Order
                </motion.button>
              )}

              {transferType === "wallet" && (
                sliderPosition === "end" ? (
                  <div className="flex items-center justify-between px-4 py-3.5 rounded-2xl"
                    style={{ background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.18)" }}>
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-emerald-100 flex items-center justify-center">
                        <Check className="h-4 w-4 text-emerald-600" />
                      </div>
                      <span className="text-[14px] font-semibold text-emerald-700">Payment Sent!</span>
                    </div>
                    <motion.button whileTap={{ scale: 0.95 }} onClick={handleViewOrder}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-semibold text-white"
                      style={{ background: "linear-gradient(135deg,#059669,#10b981)" }}>
                      <Eye className="h-4 w-4" /> View Order
                    </motion.button>
                  </div>
                ) : (
                  <div className="h-14 rounded-2xl relative overflow-hidden"
                    style={{ background: "rgba(255,149,0,0.1)" }}>
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <p className="text-[14px] font-semibold pl-12" style={{ color: "#FF9500" }}>
                        {isProcessingPayment ? "Processing…" : "Slide to pay"}
                      </p>
                    </div>
                    <motion.div
                      className="absolute left-0 top-0 h-full aspect-square rounded-2xl flex items-center justify-center touch-none"
                      style={{
                        background: "linear-gradient(135deg,#FF9500,#FF5E00)",
                        boxShadow:  "3px 0 16px rgba(255,149,0,0.45)",
                        cursor:     isProcessingPayment ? "wait" : "grab",
                      }}
                      drag={!isProcessingPayment ? "x" : false}
                      dragConstraints={{ left: 0, right: SLIDER_WIDTH }}
                      dragElastic={0.07}
                      dragMomentum={false}
                      animate={sliderControls}
                      onDrag={handleSliderDrag}
                      onDragEnd={handleDragEnd}
                      whileTap={{ scale: 1.06 }}
                    >
                      {isProcessingPayment
                        ? <Loader2 className="h-5 w-5 text-white animate-spin" />
                        : <ChevronRight className="h-6 w-6 text-white" />}
                    </motion.div>
                  </div>
                )
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Wallet Success Modal ── */}
        <AnimatePresence>
          {showSuccessModal && transferType === "wallet" && chargeData && (
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 flex items-end justify-center p-4 z-50"
              style={{ background: "rgba(0,0,0,0.45)", backdropFilter: "blur(10px)" }}
            >
              <motion.div
                initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
                exit={{ y: 80, opacity: 0 }} transition={{ type: "spring", stiffness: 300, damping: 28 }}
                className="bg-white rounded-3xl p-6 w-full max-w-sm text-center"
                style={{ boxShadow: "0 -8px 40px rgba(0,0,0,0.14)" }}
              >
                <div className="w-10 h-1 rounded-full bg-gray-200 mx-auto mb-5" />
                <motion.div
                  initial={{ scale: 0 }} animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 300, damping: 18, delay: 0.08 }}
                  className="w-20 h-20 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-4"
                >
                  <CheckCircle2 className="h-10 w-10 text-emerald-500" />
                </motion.div>
                <h3 className="text-[22px] font-bold text-gray-900 mb-1">Payment Sent! 🎉</h3>
                <p className="text-[14px] text-gray-400 mb-6">₦{fmt(getWalletAmount())} transferred successfully</p>
                <div className="flex gap-3">
                  <motion.button whileTap={{ scale: 0.96 }} onClick={() => setShowSuccessModal(false)}
                    className="flex-1 py-3.5 rounded-2xl text-[14px] font-semibold text-gray-600 bg-gray-100">
                    Close
                  </motion.button>
                  <motion.button whileTap={{ scale: 0.96 }} onClick={handleViewOrder}
                    className="flex-1 py-3.5 rounded-2xl text-[14px] font-semibold text-white flex items-center justify-center gap-2"
                    style={{ background: "linear-gradient(135deg,#FF9500,#FF5E00)", boxShadow: "0 4px 16px rgba(255,149,0,0.35)" }}>
                    <Eye className="h-4 w-4" /> Orders
                  </motion.button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Fund Wallet Modal ── */}
        <AnimatePresence>
          {showFundWallet && (
            <FundWalletModal
              accessToken={accessToken}
              onClose={() => setShowFundWallet(false)}
              onSuccess={() => { setShowFundWallet(false); refreshWalletBalance(); }}
            />
          )}
        </AnimatePresence>

        {/* ── Spotlight onboarding tour ── */}
        <AnimatePresence>
          {showTour && <SpotlightTour onFinish={handleFinishTour} />}
        </AnimatePresence>
      </div>
    </ProtectedRoute>
  );
};

export default TransferPage;