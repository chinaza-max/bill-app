"use client";

import React, { useEffect, useState, useRef, useMemo, useCallback } from "react";
import Image from "next/image";
import {
  Bell,
  ChevronDown,
  ShoppingBag,
  ArrowRight,
  Zap,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Camera,
  Upload,
  RotateCcw,
  X,
  Check,
  FlipHorizontal,
  ChevronRight,
  Sparkles,
  CalendarDays,
  Phone,
  UserCheck,
  Banknote,
} from "lucide-react";
import {
  motion,
  AnimatePresence,
} from "framer-motion";
import ProtectedRoute from "@/app/component/protect";
import WalletBalanceCard from "@/app/component/walletBalanceCard";
import useRequest from "@/hooks/useRequest";

import { useRouter, usePathname } from "next/navigation";
import BottomNav from "../component/bottomNav";
import { useSelector } from "react-redux";
import useVisibility from "../component/useVisibility";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import getErrorMessage from "@/app/component/error";
import { useNotifications } from "../../hooks/useNotifications";
import { useLocationService } from "@/hooks/locationService";
import { AttentionAnimation } from "../component/AttentionAnimation";
import { PaymentStatusBadge } from "../component/PaymentStatusBadge";
import { EmptyTransactionState } from "../component/EmptyTransactionState";
import LocationNotificationModal from "../component/LocationNotificationModal";

// ─── Google Drive image formatter ─────────────────────────────────────────────
const formatGoogleDriveImage = (url) => {
  if (!url) return "/default-avatar.png";
  if (url.includes("uc?export=view&id=")) return url;
  const match = url.match(/\/d\/(.*?)\//);
  if (match && match[1])
    return `https://drive.google.com/uc?export=view&id=${match[1]}`;
  return url;
};

// ─── Fetchers ─────────────────────────────────────────────────────────────────
const fetchUserProfile = async (accessToken) => {
  if (!accessToken) return null;
  const queryParams = new URLSearchParams({
    token: accessToken,
    apiType: "userData",
  }).toString();
  const response = await fetch(`/api/user?${queryParams}`, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (!response.ok) throw new Error(`Error: ${response.status}`);
  return response.json();
};

const fetchTransaction = async (accessToken) => {
  if (!accessToken) throw new Error("No access token");
  const queryParams = new URLSearchParams({
    limit: 3, offset: 0, token: accessToken, apiType: "getGeneralTransaction",
  }).toString();
  const response = await fetch(`/api/user?${queryParams}`, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    throw new Error(errorData?.message || `Error: ${response.status}`);
  }
  return response.json();
};

// ─── Verification Settings Fetcher ────────────────────────────────────────────
const fetchVerificationSettings = async (accessToken) => {
  if (!accessToken) throw new Error("No access token");
  const queryParams = new URLSearchParams({
    token: accessToken,
    apiType: "getVerificationSettings",
  }).toString();
  const response = await fetch(`/api/user?${queryParams}`, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    throw new Error(errorData?.message || `Error: ${response.status}`);
  }
  const json = await response.json();
  const setting = json?.data?.data ?? json?.data ?? json ?? {};
  return {
    ninVerificationEnabled: setting.ninVerificationEnabled ?? true,
    ninImageUploadEnabled: setting.ninImageUploadEnabled ?? true,
    nameVerificationEnabled: setting.nameVerificationEnabled ?? true,
    faceVerificationEnabled: setting.faceVerificationEnabled ?? true,
  };
};

// ─── Profile Picture Upload API ───────────────────────────────────────────────
const uploadProfilePicture = async (accessToken, imageFile) => {
  const formData = new FormData();
  formData.append("image", imageFile);
  formData.append("accessToken", accessToken);
  formData.append("apiType", "updateUserProfileWithImage");
  const response = await fetch("/api/user", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
    body: formData,
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    throw new Error(errorData?.message || `Upload failed: ${response.status}`);
  }
  return response.json();
};

// ─── Live Activity Ticker ─────────────────────────────────────────────────────
const FIRST_NAMES = ["Amina", "Chukwudi", "Fatima", "Emeka", "Ngozi", "Tunde", "Aisha", "Kelechi", "Blessing", "Usman", "Adaeze", "Seun", "Halima", "Tobi", "Chisom", "Musa", "Yetunde", "Ifeanyi", "Zainab", "Babatunde", "Chiamaka", "Abdullahi", "Sola", "Chinyere", "Ahmed", "Folake", "Obinna", "Rukayat", "Gbenga", "Nneka"];
const LAST_NAMES = ["Okafor", "Adeyemi", "Ibrahim", "Nwosu", "Bello", "Eze", "Lawal", "Obi", "Yusuf", "Adeleke", "Nwachukwu", "Suleiman", "Okonkwo", "Abubakar", "Dike", "Omotayo", "Garba", "Onuoha", "Aliyu", "Fashola"];

// COPY NOTE: All action labels use "withdrawal" language — avoids implying a
// marketplace/selling model. The platform facilitates peer-to-peer withdrawals,
// not buying or selling.
const ACTIONS = [
  { type: "placed", label: "just initiated a withdrawal of", icon: Clock, color: "#f59e0b" },
  { type: "completed", label: "just completed a withdrawal of", icon: CheckCircle2, color: "#16a34a" },
  { type: "order_completed", label: "withdrawal was processed —", icon: CheckCircle2, color: "#d97706" },
  { type: "cancelled", label: "cancelled a withdrawal of", icon: XCircle, color: "#dc2626" },
];

const randomBetween = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const randomName = () => `${FIRST_NAMES[randomBetween(0, FIRST_NAMES.length - 1)]} ${LAST_NAMES[randomBetween(0, LAST_NAMES.length - 1)][0]}.`;
const randomAmount = () => `₦${Math.min(randomBetween(10, 200) * 100, 20000).toLocaleString("en-NG")}`;
const randomAction = () => ACTIONS[randomBetween(0, ACTIONS.length - 1)];
const generateFeed = (count = 20) => Array.from({ length: count }, (_, i) => ({ id: i, name: randomName(), amount: randomAmount(), action: randomAction() }));

const LiveActivityTicker = () => {
  const [feed, setFeed] = useState(() => generateFeed(20));
  const [currentIndex, setCurrentIndex] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const interval = setInterval(() => {
      setVisible(false);
      setTimeout(() => {
        setCurrentIndex((prev) => {
          const next = (prev + 1) % feed.length;
          if (next === 0) setFeed(generateFeed(20));
          return next;
        });
        setVisible(true);
      }, 300);
    }, 3200);
    return () => clearInterval(interval);
  }, [feed.length]);

  const item = feed[currentIndex];
  const Icon = item.action.icon;

  return (
    <div
      className="mx-4 mb-3 overflow-hidden rounded-xl px-3 py-2 flex items-center gap-2"
      style={{ background: "rgba(251,191,36,0.08)", border: "1px solid rgba(251,191,36,0.22)" }}
    >
      <span className="relative flex-shrink-0">
        <span className="absolute inline-flex h-full w-full rounded-full animate-ping opacity-60" style={{ background: item.action.color }} />
        <span className="relative inline-flex rounded-full h-2 w-2" style={{ background: item.action.color }} />
      </span>

      <AnimatePresence mode="wait">
        {visible && (
          <motion.div
            key={`${currentIndex}-${item.id}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: "easeOut" }}
            className="flex items-center gap-1.5 min-w-0 flex-1"
          >
            <Icon className="flex-shrink-0 h-3.5 w-3.5" style={{ color: item.action.color }} />
            <p className="text-xs truncate" style={{ color: "rgba(0,0,0,0.65)" }}>
              <span className="font-semibold" style={{ color: "#92400e" }}>{item.name}</span>
              {" "}{item.action.label}{" "}
              <span className="font-bold" style={{ color: "#b45309" }}>{item.amount}</span>
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      <span
        className="ml-auto flex-shrink-0 text-[9px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded-full"
        style={{ background: "rgba(220,38,38,0.12)", color: "#dc2626", border: "1px solid rgba(220,38,38,0.25)" }}
      >
        LIVE
      </span>
    </div>
  );
};

// ─── Shared sheet wrapper ──────────────────────────────────────────────────────
const SheetWrapper = ({ children, onBackdropClick, zIndex = 50 }) => (
  <div
    style={{
      position: "fixed", inset: 0, zIndex,
      background: "rgba(0,0,0,0.55)",
      display: "flex", alignItems: "flex-end",
    }}
    onClick={(e) => { if (e.target === e.currentTarget && onBackdropClick) onBackdropClick(); }}
  >
    <motion.div
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%" }}
      transition={{ type: "spring", damping: 28, stiffness: 280 }}
      style={{
        width: "100%",
        background: "#fff",
        borderRadius: "24px 24px 0 0",
        maxWidth: 480,
        margin: "0 auto",
        overflow: "hidden",
      }}
    >
      {/* Drag handle */}
      <div style={{ display: "flex", justifyContent: "center", paddingTop: 12, paddingBottom: 4 }}>
        <div style={{ width: 36, height: 4, borderRadius: 2, background: "#e5e7eb" }} />
      </div>
      {children}
    </motion.div>
  </div>
);

// ─── In-App Camera Modal ───────────────────────────────────────────────────────
const CameraModal = ({ onCapture, onClose }) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [facingMode, setFacingMode] = useState("user");
  const [permissionErr, setPermErr] = useState("");
  const [ready, setReady] = useState(false);
  const [flash, setFlash] = useState(false);

  const startStream = useCallback(async (facing) => {
    if (streamRef.current) { streamRef.current.getTracks().forEach((t) => t.stop()); streamRef.current = null; }
    setReady(false); setPermErr("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current.play().then(() => setReady(true)).catch(() => setReady(true));
        };
      }
    } catch (err) {
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError")
        setPermErr("Camera permission denied. Allow camera access then try again.");
      else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError")
        setPermErr("No camera found on this device.");
      else if (err.name === "NotReadableError" || err.name === "TrackStartError")
        setPermErr("Camera is in use by another app. Close it and try again.");
      else setPermErr(`Camera error: ${err.message}`);
    }
  }, []);

  useEffect(() => { startStream("user"); return () => { if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop()); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFlip = () => { const next = facingMode === "user" ? "environment" : "user"; setFacingMode(next); startStream(next); };

  const handleShutter = () => {
    if (!videoRef.current || !canvasRef.current || !ready) return;
    setFlash(true); setTimeout(() => setFlash(false), 160);
    const video = videoRef.current; const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 640; canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (facingMode === "user") { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) return;
      if (streamRef.current) { streamRef.current.getTracks().forEach((t) => t.stop()); streamRef.current = null; }
      onCapture(new File([blob], `photo_${Date.now()}.jpg`, { type: "image/jpeg" }));
    }, "image/jpeg", 0.92);
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 60, background: "#000", display: "flex", flexDirection: "column" }}>
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 10, display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 16px 0" }}>
        <button type="button" onClick={() => { if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop()); onClose(); }}
          style={{ background: "rgba(0,0,0,0.55)", border: "1px solid rgba(255,255,255,0.18)", borderRadius: "50%", width: 42, height: 42, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
          <X className="h-5 w-5 text-white" />
        </button>
        <button type="button" onClick={handleFlip}
          style={{ background: "rgba(0,0,0,0.55)", border: "1px solid rgba(255,255,255,0.18)", borderRadius: "50%", width: 42, height: 42, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
          <FlipHorizontal className="h-5 w-5 text-white" />
        </button>
      </div>

      <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
        {flash && <div style={{ position: "absolute", inset: 0, zIndex: 8, background: "#fff", opacity: 0.8, pointerEvents: "none" }} />}
        {permissionErr ? (
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "0 32px", textAlign: "center", gap: 16 }}>
            <XCircle className="h-14 w-14 text-red-400" />
            <p style={{ color: "#fff", fontSize: 14, lineHeight: 1.6 }}>{permissionErr}</p>
            <button type="button" onClick={() => startStream(facingMode)} style={{ padding: "10px 28px", borderRadius: 10, background: "#f59e0b", border: "none", fontSize: 14, fontWeight: 600, color: "#fff", cursor: "pointer" }}>Try again</button>
          </div>
        ) : (
          <>
            {!ready && (
              <div style={{ position: "absolute", inset: 0, zIndex: 4, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12 }}>
                <RefreshCw className="h-9 w-9 text-amber-400 animate-spin" />
                <p style={{ color: "rgba(255,255,255,0.6)", fontSize: 13 }}>Starting camera…</p>
              </div>
            )}
            <video ref={videoRef} playsInline muted
              style={{ width: "100%", height: "100%", objectFit: "cover", transform: facingMode === "user" ? "scaleX(-1)" : "none", opacity: ready ? 1 : 0, transition: "opacity 0.3s ease" }} />
            {ready && (
              <div style={{ position: "absolute", inset: 0, zIndex: 3, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
                <div style={{ width: 210, height: 210, borderRadius: "50%", border: "2px solid rgba(255,255,255,0.4)", boxShadow: "0 0 0 9999px rgba(0,0,0,0.3)" }} />
              </div>
            )}
          </>
        )}
      </div>
      <canvas ref={canvasRef} style={{ display: "none" }} />
      <div style={{ height: 130, background: "rgba(0,0,0,0.85)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <button type="button" onClick={handleShutter} disabled={!ready || !!permissionErr} aria-label="Take photo"
          style={{ width: 72, height: 72, borderRadius: "50%", background: ready && !permissionErr ? "#ffffff" : "rgba(255,255,255,0.25)", border: "5px solid rgba(255,255,255,0.5)", boxShadow: ready && !permissionErr ? "0 0 0 6px rgba(255,255,255,0.12)" : "none", display: "flex", alignItems: "center", justifyContent: "center", cursor: ready && !permissionErr ? "pointer" : "not-allowed", transition: "all 0.15s ease" }}>
          <Camera className="h-7 w-7 text-gray-800" />
        </button>
      </div>
    </div>
  );
};

// ─── Profile Picture Sheet ─────────────────────────────────────────────────────
const ProfilePictureSheet = ({ onClose, onUploaded, accessToken }) => {
  const [stage, setStage] = useState("picker");
  const [previewSrc, setPreviewSrc] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const galleryInputRef = useRef(null);

  const handleCameraCapture = useCallback((file) => {
    setPreviewSrc(URL.createObjectURL(file));
    setSelectedFile(file);
    setStage("preview");
  }, []);

  const handleGalleryFile = useCallback((e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    if (!file.type.startsWith("image/")) { setErrorMsg("Please select a valid image file."); setStage("error"); return; }
    const reader = new FileReader();
    reader.onload = (ev) => { setPreviewSrc(ev.target.result); setSelectedFile(file); setStage("preview"); };
    reader.onerror = () => { setErrorMsg("Could not read file. Please try again."); setStage("error"); };
    reader.readAsDataURL(file);
  }, []);

  const handleConfirm = async () => {
    if (!selectedFile) return;
    setStage("uploading");
    try {
      const result = await uploadProfilePicture(accessToken, selectedFile);
      const newUrl = result?.data?.data?.imageUrl ?? result?.data?.imageUrl ?? result?.imageUrl ?? null;
      setStage("done");
      setTimeout(() => onUploaded(newUrl), 800);
    } catch (err) {
      setErrorMsg(err.message || "Upload failed. Please try again.");
      setStage("error");
    }
  };

  const handleRetake = () => {
    if (previewSrc?.startsWith("blob:")) URL.revokeObjectURL(previewSrc);
    setPreviewSrc(null); setSelectedFile(null); setErrorMsg(""); setStage("picker");
  };

  if (stage === "camera") return <CameraModal onCapture={handleCameraCapture} onClose={() => setStage("picker")} />;

  return (
    <SheetWrapper onBackdropClick={onClose}>
      <input ref={galleryInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={handleGalleryFile} aria-hidden="true" tabIndex={-1} />

      {/* Header row */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "4px 16px 0" }}>
        <div style={{ width: 30 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div style={{ width: 28, height: 28, borderRadius: "50%", background: "linear-gradient(135deg, #92400e, #d97706)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Camera className="h-3.5 w-3.5 text-white" />
          </div>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#92400e", letterSpacing: "0.04em", textTransform: "uppercase" }}>Profile Photo</span>
        </div>
        <button type="button" onClick={onClose}
          style={{ background: "#f3f4f6", border: "none", borderRadius: "50%", width: 30, height: 30, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
          <X className="h-4 w-4 text-gray-500" />
        </button>
      </div>

      {/* ── PICKER ── */}
      {stage === "picker" && (
        <div style={{ padding: "20px 24px 36px" }}>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 20 }}>
            <div style={{ width: 88, height: 88, borderRadius: "50%", background: "linear-gradient(135deg, #fef3c7, #fde68a)", border: "3px dashed #fbbf24", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Camera className="h-9 w-9 text-amber-400" />
            </div>
          </div>

          <p style={{ fontSize: 19, fontWeight: 700, color: "#78350f", marginBottom: 4, textAlign: "center" }}>Add a profile photo</p>
          <p style={{ fontSize: 13, color: "#a16207", marginBottom: 24, textAlign: "center", lineHeight: 1.5 }}>
            Help verify your identity — takes less than a minute.
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <button type="button" onClick={() => setStage("camera")}
              style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", borderRadius: 14, background: "linear-gradient(135deg, #fef3c7, #fde68a)", border: "1px solid #fbbf24", cursor: "pointer", width: "100%" }}>
              <div style={{ width: 42, height: 42, borderRadius: 12, background: "#f59e0b", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <Camera className="h-5 w-5 text-white" />
              </div>
              <div style={{ textAlign: "left" }}>
                <p style={{ fontSize: 14, fontWeight: 600, color: "#78350f", margin: 0 }}>Take a photo</p>
                <p style={{ fontSize: 12, color: "#a16207", margin: 0 }}>Opens live camera view</p>
              </div>
              <ChevronRight className="h-4 w-4 text-amber-400 ml-auto" />
            </button>

            <button type="button" onClick={() => galleryInputRef.current?.click()}
              style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", borderRadius: 14, background: "#f9fafb", border: "1px solid #e5e7eb", cursor: "pointer", width: "100%" }}>
              <div style={{ width: 42, height: 42, borderRadius: 12, background: "#b45309", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <Upload className="h-5 w-5 text-white" />
              </div>
              <div style={{ textAlign: "left" }}>
                <p style={{ fontSize: 14, fontWeight: 600, color: "#374151", margin: 0 }}>Upload from gallery</p>
                <p style={{ fontSize: 12, color: "#6b7280", margin: 0 }}>Choose an existing photo</p>
              </div>
              <ChevronRight className="h-4 w-4 text-gray-300 ml-auto" />
            </button>
          </div>

          <button type="button" onClick={onClose}
            style={{ width: "100%", marginTop: 20, padding: "10px 0", background: "none", border: "none", fontSize: 13, color: "#9ca3af", cursor: "pointer" }}>
            Skip for now
          </button>
        </div>
      )}

      {/* ── PREVIEW ── */}
      {stage === "preview" && previewSrc && (
        <div style={{ padding: "20px 24px 36px", textAlign: "center" }}>
          <p style={{ fontSize: 19, fontWeight: 700, color: "#78350f", marginBottom: 4 }}>Looks good?</p>
          <p style={{ fontSize: 13, color: "#a16207", marginBottom: 20 }}>Preview your photo before saving.</p>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 24 }}>
            <div style={{ width: 140, height: 140, borderRadius: "50%", overflow: "hidden", border: "4px solid #f59e0b", boxShadow: "0 0 0 4px #fef3c7" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previewSrc} alt="Preview" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button type="button" onClick={handleRetake}
              style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "12px 0", borderRadius: 12, background: "#f3f4f6", border: "1px solid #e5e7eb", fontSize: 14, fontWeight: 500, color: "#374151", cursor: "pointer" }}>
              <RotateCcw className="h-4 w-4" /> Retake
            </button>
            <button type="button" onClick={handleConfirm}
              style={{ flex: 2, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "12px 0", borderRadius: 12, background: "linear-gradient(135deg, #92400e, #d97706)", border: "none", fontSize: 14, fontWeight: 600, color: "#fff", cursor: "pointer" }}>
              <Check className="h-4 w-4" /> Save photo
            </button>
          </div>
        </div>
      )}

      {/* ── UPLOADING ── */}
      {stage === "uploading" && (
        <div style={{ padding: "28px 24px 40px", textAlign: "center" }}>
          {previewSrc && (
            <div style={{ display: "flex", justifyContent: "center", marginBottom: 20 }}>
              <div style={{ width: 100, height: 100, borderRadius: "50%", overflow: "hidden", border: "3px solid #f59e0b", opacity: 0.7 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={previewSrc} alt="Uploading" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </div>
            </div>
          )}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 8 }}>
            <RefreshCw className="h-5 w-5 animate-spin text-amber-600" />
            <p style={{ fontSize: 15, fontWeight: 500, color: "#78350f" }}>Uploading…</p>
          </div>
          <p style={{ fontSize: 12, color: "#a16207" }}>Almost done, please wait</p>
        </div>
      )}

      {/* ── DONE ── */}
      {stage === "done" && (
        <div style={{ padding: "28px 24px 40px", textAlign: "center" }}>
          <div style={{ width: 64, height: 64, borderRadius: "50%", background: "#dcfce7", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 12px" }}>
            <CheckCircle2 className="h-8 w-8 text-green-600" />
          </div>
          <p style={{ fontSize: 16, fontWeight: 600, color: "#15803d" }}>Photo saved!</p>
          <p style={{ fontSize: 12, color: "#6b7280", marginTop: 4 }}>Your profile photo has been updated.</p>
        </div>
      )}

      {/* ── ERROR ── */}
      {stage === "error" && (
        <div style={{ padding: "20px 24px 36px", textAlign: "center" }}>
          <div style={{ width: 64, height: 64, borderRadius: "50%", background: "#fee2e2", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 12px" }}>
            <XCircle className="h-8 w-8 text-red-500" />
          </div>
          <p style={{ fontSize: 15, fontWeight: 600, color: "#b91c1c", marginBottom: 6 }}>Upload failed</p>
          <p style={{ fontSize: 12, color: "#6b7280", marginBottom: 20 }}>{errorMsg}</p>
          <div style={{ display: "flex", gap: 10 }}>
            <button type="button" onClick={handleRetake}
              style={{ flex: 1, padding: "11px 0", borderRadius: 12, background: "#f3f4f6", border: "1px solid #e5e7eb", fontSize: 14, fontWeight: 500, color: "#374151", cursor: "pointer" }}>Try again</button>
            <button type="button" onClick={onClose}
              style={{ flex: 1, padding: "11px 0", borderRadius: 12, background: "none", border: "1px solid #e5e7eb", fontSize: 14, color: "#9ca3af", cursor: "pointer" }}>Cancel</button>
          </div>
        </div>
      )}
    </SheetWrapper>
  );
};

// ─── Profile Info Completion Sheet ────────────────────────────────────────────
const ProfileInfoSheet = ({ onClose, onAction, missingDOB, missingPhone }) => {
  const missing = [];
  if (missingDOB) missing.push({ icon: CalendarDays, label: "Date of birth", sub: "Required for identity verification & account security" });
  if (missingPhone) missing.push({ icon: Phone, label: "Phone number", sub: "Needed for withdrawal confirmations & support" });

  return (
    <SheetWrapper onBackdropClick={onClose}>
      {/* Header row */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "4px 16px 0" }}>
        <div style={{ width: 30 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div style={{ width: 28, height: 28, borderRadius: "50%", background: "linear-gradient(135deg, #78350f, #b45309)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Sparkles className="h-3.5 w-3.5 text-white" />
          </div>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#92400e", letterSpacing: "0.04em", textTransform: "uppercase" }}>Complete Profile</span>
        </div>
        <button type="button" onClick={onClose}
          style={{ background: "#f3f4f6", border: "none", borderRadius: "50%", width: 30, height: 30, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
          <X className="h-4 w-4 text-gray-500" />
        </button>
      </div>

      <div style={{ padding: "20px 24px 36px" }}>
        {/* Hero area */}
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 20 }}>
          <div style={{ position: "relative" }}>
            <div style={{ width: 80, height: 80, borderRadius: "50%", background: "linear-gradient(135deg, #fef3c7, #fde68a)", border: "3px solid #fbbf24", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <UserCheck className="h-9 w-9 text-amber-500" />
            </div>
            <div style={{ position: "absolute", inset: -4, borderRadius: "50%", border: "2px solid #fbbf24", opacity: 0.4, animation: "ping 1.8s cubic-bezier(0,0,0.2,1) infinite" }} />
          </div>
        </div>

        <p style={{ fontSize: 19, fontWeight: 700, color: "#78350f", marginBottom: 6, textAlign: "center" }}>
          Almost there!
        </p>
        {/* COPY: no mention of merchants or matching — purely identity/security framing */}
        <p style={{ fontSize: 13, color: "#a16207", marginBottom: 24, textAlign: "center", lineHeight: 1.55 }}>
          A few more details help verify your identity and keep your account secure.
        </p>

        {/* Missing field cards */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 24 }}>
          {missing.map(({ icon: Icon, label, sub }) => (
            <div key={label}
              style={{ display: "flex", alignItems: "center", gap: 14, padding: "13px 15px", borderRadius: 14, background: "linear-gradient(135deg, #fef9ee, #fef3c7)", border: "1px solid #fde68a" }}>
              <div style={{ width: 40, height: 40, borderRadius: 11, background: "rgba(245,158,11,0.15)", border: "1px solid rgba(245,158,11,0.3)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <Icon className="h-4.5 w-4.5 text-amber-600" style={{ width: 18, height: 18 }} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontSize: 13, fontWeight: 600, color: "#78350f", margin: 0 }}>{label}</p>
                <p style={{ fontSize: 11.5, color: "#a16207", margin: "2px 0 0", lineHeight: 1.4 }}>{sub}</p>
              </div>
              <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#f59e0b", flexShrink: 0 }} />
            </div>
          ))}
        </div>

        {/* CTA */}
        <button type="button" onClick={onAction}
          style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "14px 0", borderRadius: 14, background: "linear-gradient(135deg, #92400e 0%, #b45309 50%, #d97706 100%)", border: "none", fontSize: 15, fontWeight: 700, color: "#fff", cursor: "pointer", boxShadow: "0 4px 16px rgba(146,64,14,0.30)", letterSpacing: "0.01em" }}>
          Update now <ChevronRight className="h-4 w-4" />
        </button>

        <button type="button" onClick={onClose}
          style={{ width: "100%", marginTop: 12, padding: "10px 0", background: "none", border: "none", fontSize: 13, color: "#9ca3af", cursor: "pointer" }}>
          Skip for now
        </button>
      </div>
    </SheetWrapper>
  );
};

// ─── Spotlight Tour ────────────────────────────────────────────────────────────
const TOUR_STEPS = [
  {
    id: "tour-avatar",
    title: "Your profile",
    body: "This is your avatar and name. Tap it anytime to view or edit your profile, and use the small camera icon to update your photo.",
  },
  {
    id: "tour-bell",
    title: "Notifications",
    body: "Tap the bell to see updates about your withdrawals, payments and account activity. A red badge shows how many are unread.",
  },
  {
    id: "tour-switch",
    title: "Switch to Merchant",
    body: "Tap this dropdown and choose Merchant to switch into merchant mode — manage requests, process withdrawals and view your merchant dashboard. Choose Client to switch back at any time.",
  },
  {
    id: "tour-wallet",
    title: "Wallet balance",
    body: "Your current wallet balance is shown here. Tap the eye icon to show or hide it, and use refresh to get the latest balance.",
  },
  {
    id: "tour-order",
    title: "Withdraw funds",
    body: "Tap here to initiate a fast, secure peer-to-peer withdrawal.",
  },
  {
    id: "tour-transactions",
    title: "Recent transactions",
    body: "Your most recent transactions appear here. Tap View All to see your full transaction history.",
  },
  {
    id: "tour-bottomnav",
    title: "Navigation bar",
    body: "Use this bottom bar to move between Home, P2P, History and the rest of the app.",
  },
];

const SpotlightTour = ({ onFinish }) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState(null);

  const step = TOUR_STEPS[stepIndex];

  useEffect(() => {
    const el = document.getElementById(step.id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      const t = setTimeout(() => {
        const r = el.getBoundingClientRect();
        setRect(r);
      }, 250);
      return () => clearTimeout(t);
    } else {
      setRect(null);
    }
  }, [stepIndex, step.id]);

  const handleNext = () => {
    if (stepIndex < TOUR_STEPS.length - 1) setStepIndex((i) => i + 1);
    else onFinish();
  };

  const handlePrev = () => {
    if (stepIndex > 0) setStepIndex((i) => i - 1);
  };

  const pad = 8;
  const highlightStyle = rect
    ? {
      position: "fixed",
      top: rect.top - pad,
      left: rect.left - pad,
      width: rect.width + pad * 2,
      height: rect.height + pad * 2,
      borderRadius: 16,
      boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)",
      border: "2px solid #fbbf24",
      zIndex: 9998,
      pointerEvents: "none",
      transition: "all 0.3s ease",
    }
    : {
      position: "fixed",
      inset: 0,
      background: "rgba(0,0,0,0.55)",
      zIndex: 9998,
    };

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
    if (spaceBelow > 180) {
      tooltipStyle.top = rect.bottom + pad + 12;
    } else {
      tooltipStyle.top = Math.max(rect.top - pad - 12 - 170, 12);
    }
  } else {
    tooltipStyle.top = "50%";
    tooltipStyle.transform = "translateY(-50%)";
  }

  return (
    <>
      <div style={highlightStyle} onClick={onFinish} />
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          ...tooltipStyle,
          background: "#fff",
          borderRadius: 16,
          padding: "16px 18px",
          boxShadow: "0 10px 30px rgba(0,0,0,0.25)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
          <div>
            <p style={{ fontSize: 11, fontWeight: 700, color: "#d97706", textTransform: "uppercase", letterSpacing: "0.06em", margin: 0 }}>
              Step {stepIndex + 1} of {TOUR_STEPS.length}
            </p>
            <p style={{ fontSize: 16, fontWeight: 700, color: "#78350f", margin: "2px 0 6px" }}>{step.title}</p>
          </div>
          <button type="button" onClick={onFinish}
            style={{ background: "#f3f4f6", border: "none", borderRadius: "50%", width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}>
            <X className="h-3.5 w-3.5 text-gray-500" />
          </button>
        </div>

        <p style={{ fontSize: 13, color: "#57534e", lineHeight: 1.55, margin: "0 0 14px" }}>{step.body}</p>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <button type="button" onClick={onFinish}
            style={{ fontSize: 13, color: "#9ca3af", background: "none", border: "none", cursor: "pointer", padding: "8px 4px" }}>
            Skip tour
          </button>
          <div style={{ display: "flex", gap: 8 }}>
            {stepIndex > 0 && (
              <button type="button" onClick={handlePrev}
                style={{ padding: "9px 16px", borderRadius: 10, background: "#f3f4f6", border: "1px solid #e5e7eb", fontSize: 13, fontWeight: 500, color: "#374151", cursor: "pointer" }}>
                Back
              </button>
            )}
            <button type="button" onClick={handleNext}
              style={{ padding: "9px 18px", borderRadius: 10, background: "linear-gradient(135deg, #92400e, #d97706)", border: "none", fontSize: 13, fontWeight: 700, color: "#fff", cursor: "pointer" }}>
              {stepIndex < TOUR_STEPS.length - 1 ? "Next" : "Done"}
            </button>
          </div>
        </div>
      </motion.div>
    </>
  );
};

// ─── Mint Bundle Illustration ──────────────────────────────────────────────────
// Inline SVG (no external asset / network request) depicting a full, thick
// bundle of banded, freshly-minted ₦ notes — built with a visible page-edge
// stack (so it reads as *volume*, not a single flat card) plus a second
// smaller bundle behind it for an "abundance" read, a wraparound band, a
// currency medallion, and sparkle accents for "mint" condition.
const MintBundleIllustration = ({ size = 108 }) => (
  <svg
    width={size}
    height={size * 0.78}
    viewBox="0 0 148 116"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    style={{ display: "block" }}
  >
    <defs>
      <linearGradient id="bandShine" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity="0.32" />
        <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
        <stop offset="1" stopColor="#fff" stopOpacity="0.12" />
      </linearGradient>
      <linearGradient id="edgeShade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fde68a" />
        <stop offset="1" stopColor="#eab308" />
      </linearGradient>
    </defs>

    {/* soft contact shadow grounding the bundles */}
    <ellipse cx="76" cy="108" rx="60" ry="7" fill="#000" opacity="0.16" />

    {/* ── secondary bundle, smaller, tucked behind-left for "abundance" ── */}
    <g transform="translate(2,40) rotate(-9 30 30)">
      {Array.from({ length: 5 }).map((_, i) => (
        <rect key={i} x={0} y={i * 1.8} width="58" height="30" rx="3" fill="url(#edgeShade)" opacity={0.55 + i * 0.06} />
      ))}
      <rect x="0" y="0" width="58" height="30" rx="4" fill="#fef3c7" stroke="#f59e0b" strokeWidth="1" />
      <rect x="0" y="11" width="58" height="9" fill="#dc2626" opacity="0.9" />
    </g>

    {/* ── main bundle: thick page-edge stack + top band face ── */}
    <g transform="translate(30,6)">
      {/* stacked note edges — this is what sells "thick bundle" over "one note" */}
      <g transform="translate(0,26)">
        <rect x="0" y="0" width="104" height="40" rx="5" fill="#fef9e7" stroke="#d97706" strokeWidth="1.2" />
        {Array.from({ length: 11 }).map((_, i) => (
          <line key={i} x1="3" x2="101" y1={4 + i * 3.2} y2={4 + i * 3.2} stroke="#f2d097" strokeWidth="0.7" opacity="0.8" />
        ))}
        {/* faint side numerals hinting at a denomination stack */}
        <text x="6" y="34" fontSize="6" fontWeight="700" fill="#b45309" opacity="0.55" fontFamily="Arial, sans-serif">500</text>
        <text x="90" y="34" fontSize="6" fontWeight="700" fill="#b45309" opacity="0.55" fontFamily="Arial, sans-serif">500</text>
      </g>

      {/* top face note — the "cover" of the bundle */}
      <g>
        <rect x="0" y="0" width="104" height="30" rx="5" fill="#fde68a" stroke="#f59e0b" strokeWidth="1.3" />
        <path d="M6 8 C 22 2, 40 14, 58 8 S 92 2, 98 8" stroke="#f59e0b" strokeWidth="0.8" opacity="0.4" fill="none" />
        <path d="M6 23 C 22 28, 40 18, 58 23 S 92 28, 98 23" stroke="#f59e0b" strokeWidth="0.8" opacity="0.4" fill="none" />
        <circle cx="80" cy="15" r="10.5" fill="#fff7e0" stroke="#d97706" strokeWidth="1.2" />
        <text x="80" y="19.5" textAnchor="middle" fontSize="13" fontWeight="700" fill="#92400e" fontFamily="Arial, sans-serif">₦</text>
        <text x="10" y="11" fontSize="6.5" fontWeight="800" fill="#b45309" fontFamily="Arial, sans-serif" opacity="0.85">NEW</text>
        <text x="10" y="24" fontSize="6.5" fontWeight="800" fill="#b45309" fontFamily="Arial, sans-serif" opacity="0.85">MINT</text>
      </g>

      {/* wraparound paper band across the middle of the whole bundle */}
      <g transform="translate(-3,20)">
        <rect x="0" y="0" width="110" height="17" rx="3" fill="#dc2626" />
        <rect x="0" y="0" width="110" height="17" rx="3" fill="url(#bandShine)" />
        <text x="55" y="12" textAnchor="middle" fontSize="9" fontWeight="800" fill="#fff" fontFamily="Arial, sans-serif" letterSpacing="0.6">
          MINT BUNDLE
        </text>
      </g>
    </g>

    {/* sparkle accents = freshly minted /  */}
    <g fill="#fff7e0">
      <path d="M132 10 l2 4.4 4.4 2 -4.4 2 -2 4.4 -2 -4.4 -4.4 -2 4.4 -2 z" opacity="0.95" />
      <path d="M18 10 l1.3 2.8 2.8 1.3 -2.8 1.3 -1.3 2.8 -1.3 -2.8 -2.8 -1.3 2.8 -1.3 z" opacity="0.8" />
      <path d="M118 78 l1.1 2.4 2.4 1.1 -2.4 1.1 -1.1 2.4 -1.1 -2.4 -2.4 -1.1 2.4 -1.1 z" opacity="0.7" />
    </g>
  </svg>
);

// ─── Special Withdrawal background image ──────────────────────────────────────
// Drop your own image file into the `/public` folder of the Next.js app and
// put its filename here (must start with "/"). e.g. if you add
// `public/mint-bundle.jpg`, set this to "/mint-bundle.jpg".
// Leave it as-is (or point it at a file that doesn't exist) and the card
// automatically falls back to the built-in SVG illustration below — so this
// is safe to test with before the real asset is ready.
const SPECIAL_WITHDRAWAL_BG_SRC = "/bundle-single.png";

const SpecialWithdrawalCard = ({ onClick }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);

  return (
    <motion.button whileTap={{ scale: 0.97 }} onClick={onClick}
      style={{
        flex: 1, position: "relative", overflow: "hidden", borderRadius: 18,
        background: imgFailed ? "linear-gradient(135deg, #78350f 0%, #92400e 40%, #a16207 100%)" : "#78350f",
        border: "none", cursor: "pointer", padding: 0, textAlign: "left",
        boxShadow: "0 4px 18px rgba(120,53,15,0.22)",
        display: "flex", flexDirection: "column",
      }}>

      {/* ── your image, if it loads ── */}
      {!imgFailed && (
        <Image
          src={SPECIAL_WITHDRAWAL_BG_SRC}
          alt=""
          fill
          sizes="200px"
          style={{ objectFit: "cover", opacity: imgLoaded ? 1 : 0, transition: "opacity 0.25s ease" }}
          onLoad={() => setImgLoaded(true)}
          onError={() => setImgFailed(true)}
        />
      )}

      {/* brand-tint overlay so the title/subtitle stay readable over any photo you drop in */}
      <div style={{
        position: "absolute", inset: 0,
        background: imgFailed
          ? "transparent"
          : "linear-gradient(135deg, rgba(120,53,15,0.86) 0%, rgba(146,64,14,0.72) 45%, rgba(161,98,7,0.48) 100%)",
      }} />

      {/* shine sweep — kept on top of the image/gradient */}
      <motion.div className="absolute inset-0 -skew-x-12 pointer-events-none"
        style={{ background: "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.10) 50%, transparent 100%)" }}
        initial={{ x: "-100%" }} animate={{ x: "220%" }} transition={{ duration: 1.8, delay: 0.8, ease: "easeInOut" }} />
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", backgroundImage: "radial-gradient(circle at 12% 85%, rgba(255,255,255,0.10) 0%, transparent 50%)" }} />

      {/* ── fallback SVG bundle — only shown if your image file isn't found ── */}
      {imgFailed && (
        <div style={{ position: "absolute", bottom: 2, right: -6, pointerEvents: "none", filter: "drop-shadow(0 4px 8px rgba(0,0,0,0.28))" }}>
          <MintBundleIllustration size={104} />
        </div>
      )}

      {/* corner ribbon flagging this as the "mint" option */}
      <div style={{
        position: "absolute", top: 10, right: -26, width: 110, transform: "rotate(35deg)",
        background: "#dc2626", color: "#fff", fontSize: 9, fontWeight: 800, letterSpacing: "0.06em",
        textAlign: "center", padding: "2px 0", boxShadow: "0 2px 6px rgba(0,0,0,0.25)", zIndex: 2,
      }}>
        New
      </div>

      <div style={{ position: "relative", zIndex: 1, padding: "18px 14px", display: "flex", flexDirection: "column", height: "100%" }}>
        <div style={{ width: 38, height: 38, borderRadius: 12, background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.25)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 12 }}>
          <Banknote className="h-4.5 w-4.5 text-white" style={{ width: 18, height: 18 }} />
        </div>
        <p style={{ margin: 0, fontSize: 14, fontWeight: 800, color: "#fff", lineHeight: 1.25, textShadow: imgFailed ? "none" : "0 1px 4px rgba(0,0,0,0.35)" }}>Special Withdrawal</p>
        {/* copy spells out: mint condition + ₦ + bundled + your choice of denomination */}
        <p style={{ margin: "4px 0 14px", fontSize: 11, color: "rgba(255,255,255,0.85)", lineHeight: 1.4, maxWidth: imgFailed ? "58%" : "100%", textShadow: imgFailed ? "none" : "0 1px 4px rgba(0,0,0,0.4)" }}>
          ₦ bundles — pick your denomination
        </p>
        <div style={{ marginTop: "auto", display: "inline-flex", alignItems: "center", gap: 4, padding: "5px 10px", borderRadius: 99, background: "rgba(255,255,255,0.18)", border: "1px solid rgba(255,255,255,0.28)", fontSize: 11, fontWeight: 700, color: "#fff", width: "fit-content" }}>
          <Sparkles style={{ width: 11, height: 11 }} /><span>Explore</span><ArrowRight style={{ width: 11, height: 11 }} />
        </div>
      </div>
    </motion.button>
  );
};

// ─── Main Component ────────────────────────────────────────────────────────────
const MobileApp = () => {
  const [userType, setUserType] = useState("Client");
  const [activeTab, setActiveTab] = useState("home");
  const [firstName, setFirstName] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [walletBalance, setWalletBalance] = useState(0);
  const [isBalanceVisible, setIsBalanceVisible] = useState(false);
  const [showPulseAnimation, setShowPulseAnimation] = useState(false);
  const [hasInteractedWithSwitch, setHasInteractedWithSwitch] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // ── Tour state ────────────────────────────────────────────────────────
  // tourDone = true means: tour was already seen (on mount) OR just finished.
  // Sheets are only allowed to open once tourDone is true.
  const [showTour, setShowTour] = useState(false);
  const [tourDone, setTourDone] = useState(false);

  // ── Pending sheet data — computed while tour runs, applied after ──────
  // We store the queue we *want* to show, but only commit it to sheetQueue
  // once tourDone flips to true.
  const pendingSheetQueueRef = useRef([]);

  // ── Sheet queue system ────────────────────────────────────────────────
  const [sheetQueue, setSheetQueue] = useState([]);
  const [missingFields, setMissingFields] = useState({ dob: false, phone: false });
  const queueTimerRef = useRef(null);

  const dequeue = useCallback(() => {
    setSheetQueue((prev) => prev.slice(1));
  }, []);

  const activeSheet = sheetQueue[0] ?? null;

  // ── Merchant navigation loading state ────────────────────────────────────
  const [isMerchantNavLoading, setIsMerchantNavLoading] = useState(false);

  const { token } = useNotifications();
  const [numberOfOrder, setNumberOfOrder] = useState(0);

  const data2 = useSelector((state) => state.user);
  const accessToken = useSelector((state) => state.user.accessToken);
  const isAuthenticated = useSelector((state) => state.user.isAuthenticated);
  const myUserData = useSelector((state) => state.user.user);

  const dropdownRef = useRef(null);
  const pulseTimerRef = useRef(null);

  const { data: order, request: getOrder } = useRequest();
  const { request: StoreFCMToken } = useRequest();

  // ── Query client for manual invalidation ──────────────────────────────
  const queryClient = useQueryClient();

  useVisibility();

  const router = useRouter();
  const pathname = usePathname();

  const {
    data: profileData,
    refetch: refetchProfile,
    isFetching: isProfileFetching,
  } = useQuery({
    queryKey: ["userProfile", accessToken],
    queryFn: () => fetchUserProfile(accessToken),
    enabled: !!accessToken,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    retry: 1,
  });

  const {
    data: transactionData,
    isError,
    error,
    refetch: refetchTransactions,
  } = useQuery({
    queryKey: ["transactions", accessToken],
    queryFn: () => fetchTransaction(accessToken),
    enabled: !!accessToken,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    retry: 1,
    keepPreviousData: true,
  });

  useEffect(() => {
    if (!accessToken) return;
    queryClient.invalidateQueries({ queryKey: ["userProfile", accessToken] });
    queryClient.invalidateQueries({ queryKey: ["transactions", accessToken] });
  }, [pathname, accessToken, queryClient]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible" && accessToken) {
        refetchProfile(); refetchTransactions(); fetchUnreadCount();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [accessToken]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchUnreadCount = useCallback(async () => {
    if (!accessToken) return;
    try {
      const who = typeof window !== "undefined" && localStorage.getItem("who") === "client" ? "CLIENT" : "MERCHANT";
      const q = new URLSearchParams({ apiType: "notificationCountUnread", user_type: who, token: accessToken }).toString();
      const res = await fetch(`/api/user?${q}`, { method: "GET", headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` } });
      if (!res.ok) return;
      const json = await res.json();
      setUnreadCount(Number(json?.data?.data?.unreadCount ?? 0));
    } catch { /* non-critical */ }
  }, [accessToken]);

  useEffect(() => {
    if (typeof window !== "undefined") setHasInteractedWithSwitch(localStorage.getItem("hasInteractedWithSwitch") === "true");
  }, []);

  useEffect(() => { if (accessToken) fetchUnreadCount(); }, [accessToken, fetchUnreadCount]);

  useEffect(() => {
    if (token && accessToken) StoreFCMToken("/api/user", "POST", { accessToken, apiType: "updateToken", fcmToken: token });
  }, [token, accessToken]);

  useEffect(() => {
    if (accessToken) {
      const q = new URLSearchParams({ token: accessToken, apiType: "getMyOrders", type: "active", userType: "client" }).toString();
      getOrder(`/api/user?${q}`, "GET");
    }
  }, [accessToken]);

  useEffect(() => { if (order) setNumberOfOrder(order.data?.data?.length); }, [order]);

  // ── Tour bootstrap: decide on mount whether to show tour or skip to done ──
  useEffect(() => {
    if (typeof window === "undefined") return;
    const alreadySeen = localStorage.getItem("hasSeenSpotlightTour") === "true";
    if (alreadySeen) {
      // Tour already done — unlock sheets immediately
      setTourDone(true);
    } else {
      // Show tour after a short settle delay (no sheets can open yet)
      const t = setTimeout(() => setShowTour(true), 1500);
      return () => clearTimeout(t);
    }
  }, []);

  // ── When tour finishes (or is skipped): mark done, flush pending sheets ──
  const handleFinishTour = useCallback(() => {
    setShowTour(false);
    if (typeof window !== "undefined") localStorage.setItem("hasSeenSpotlightTour", "true");
    setTourDone(true);
  }, []);

  // ── Once tourDone flips true, flush any sheets that were computed while
  //    the tour was running (stored in pendingSheetQueueRef). ────────────
  useEffect(() => {
    if (!tourDone) return;
    const pending = pendingSheetQueueRef.current;
    if (pending.length > 0) {
      // Small delay so the tour exit animation finishes cleanly first
      const t = setTimeout(() => {
        setSheetQueue(pending);
        pendingSheetQueueRef.current = [];
      }, 600);
      return () => clearTimeout(t);
    }
  }, [tourDone]);

  const handleSwitchInteraction = () => {
    setHasInteractedWithSwitch(true);
    localStorage.setItem("hasInteractedWithSwitch", "true");
    setShowPulseAnimation(false);
    if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
  };

  const setupPulseTimer = () => {
    if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    if (!hasInteractedWithSwitch) { setShowPulseAnimation(true); setTimeout(() => setShowPulseAnimation(false), 3000); }
    pulseTimerRef.current = setTimeout(setupPulseTimer, 300000);
  };

  const toggleBalanceVisibility = () => setIsBalanceVisible((v) => !v);

  // ── Profile data → build sheet queue; respect tour gate ──────────────
  useEffect(() => {
    const freshUser = profileData?.data?.data ?? profileData?.data?.user ?? null;
    const user = freshUser ?? data2?.user?.user;
    if (!user) return;

    try {
      setImageUrl(user.imageUrl);
      setFirstName(user.firstName || "");
      const raw = user.walletBalance;
      let walletData = { current: 0, previous: 0 };
      if (typeof raw === "string") walletData = JSON.parse(raw);
      else if (typeof raw === "object" && raw !== null) walletData = raw;
      setWalletBalance(walletData?.current ?? walletData?.previous ?? 0);
    } catch { setWalletBalance(0); }

    if (queueTimerRef.current) clearTimeout(queueTimerRef.current);

    queueTimerRef.current = setTimeout(() => {
      const needsPic = user.imageUrlUpdated === false;
      const missDOB = (!user.dateOfBirth || user.dateOfBirth === "");
      const hasPhone = !!(
        (user.tel && user.tel !== "") ||
        (user.phone && user.phone !== "") ||
        (user.phoneNumber && user.phoneNumber !== "")
      );
      const missPhone = !hasPhone;
      const needsInfo = missDOB || missPhone;

      setMissingFields({ dob: missDOB, phone: missPhone });

      const nextQueue = [];
      if (needsInfo) nextQueue.push("profileInfo");
      if (needsPic) nextQueue.push("profilePic");

      if (nextQueue.length === 0) return;

      if (tourDone) {
        // Tour already finished — open sheets directly
        setSheetQueue(nextQueue);
      } else {
        // Tour is still in progress — park the queue for later
        pendingSheetQueueRef.current = nextQueue;
      }
    }, 5000);

    return () => { if (queueTimerRef.current) clearTimeout(queueTimerRef.current); };
  }, [profileData, data2.user, tourDone]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { if (queueTimerRef.current) clearTimeout(queueTimerRef.current); }, []);

  // ── Sheet handlers ─────────────────────────────────────────────────
  const handleClosePicSheet = useCallback(() => {
    dequeue();
  }, [dequeue]);

  const handleProfileUploaded = useCallback((newUrl) => {
    if (newUrl) setImageUrl(newUrl);
    dequeue();
    refetchProfile();
  }, [dequeue, refetchProfile]);

  const handleCloseInfoSheet = useCallback(() => {
    dequeue();
  }, [dequeue]);

  const handleInfoAction = useCallback(() => {
    dequeue();
    router.push("/userProfile/ProfileInformation/updatePersonal");
  }, [dequeue, router]);

  // Manual camera icon — always allowed after tour
  const handleOpenPicSheet = useCallback(() => {
    if (!tourDone) return; // guard: don't open during tour
    setSheetQueue((prev) => {
      if (prev[0] === "profilePic") return prev;
      return ["profilePic", ...prev.filter((s) => s !== "profilePic")];
    });
  }, [tourDone]);

  useEffect(() => {
    if (error) getErrorMessage(error, router, "", isAuthenticated);
  }, [error, router, isAuthenticated]);

  useEffect(() => {
    if (typeof window !== "undefined" && pathname) localStorage.setItem("pathname", pathname);
    localStorage.setItem("who", "client");
    setupPulseTimer();
    return () => { if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current); };
  }, [pathname, hasInteractedWithSwitch]);

  const handleTabChange = (tab) => { setActiveTab(tab); router.push(`/${tab}`); };

  const moveToMerchant = useCallback(async () => {
    const u = myUserData?.user;
    let settings = { ninVerificationEnabled: true, ninImageUploadEnabled: true, nameVerificationEnabled: true, faceVerificationEnabled: true };
    setIsMerchantNavLoading(true);
    try { settings = await fetchVerificationSettings(accessToken); }
    catch { /* use defaults */ }
    finally { setIsMerchantNavLoading(false); }
    const { ninVerificationEnabled, ninImageUploadEnabled, nameVerificationEnabled, faceVerificationEnabled } = settings;
    if (ninVerificationEnabled && !u?.isNinVerified) return router.push("/userProfile/merchantProfile");
    if (ninImageUploadEnabled && !u?.isninImageVerified) return router.push("/userProfile/merchantProfile/merchantProfile1");
    if (nameVerificationEnabled && !u?.isDisplayNameMerchantSet) return router.push("/userProfile/merchantProfile/merchantProfile2");
    if (faceVerificationEnabled && !u?.isFaceVerified) return router.push("/userProfile/merchantProfile/merchantProfile3");
    const s = u?.MerchantProfile?.accountStatus;
    if (s === "rejected") return router.push("/userProfile/merchantProfile/merchantProfile5");
    if (s === "suspended") return router.push("/userProfile/merchantProfile/merchantProfile6");
    if (s === "processing" || !u?.merchantActivated) return router.push("/userProfile/merchantProfile/merchantProfile4");
    return router.push("/userProfile/merchantProfile/merchantHome");
  }, [accessToken, myUserData, router]);

  useEffect(() => {
    [
      "userProfile/merchantProfile/merchantHome", "userProfile/merchantProfile",
      "userProfile/merchantProfile/merchantProfile2", "userProfile/merchantProfile/merchantProfile3",
      "userProfile/merchantProfile/merchantProfile4", "userProfile/merchantProfile/merchantProfile5",
      "userProfile/merchantProfile/merchantProfile6", "userProfile/fundwallet",
      "history", "p2p", "userProfile",
      "userProfile/ProfileInformation/updatePersonal",
      "specialWithdrawal",
    ].forEach((r) => router.prefetch(r));
  }, [router]);

  const recentTransactions = useMemo(() => {
    if (!transactionData?.data?.data) return [];
    return transactionData.data.data.map((t) => ({
      id: t.id || Math.random().toString(),
      title: t.title || "Transaction",
      initials: t.initials || (t.title ? t.title.substring(0, 2).toUpperCase() : "TX"),
      date: t.date || new Date(t.createdAt).toLocaleDateString(),
      type: t.type || "outgoing",
      amount: t.amount || "0.00 ₦",
      paymentStatus: t.paymentStatus || "pending",
    }));
  }, [transactionData]);

  const handleManualRefresh = useCallback(() => { refetchProfile(); refetchTransactions(); }, [refetchProfile, refetchTransactions]);

  const renderTransactionsSection = () => {
    if (!transactionData && isError) return <EmptyTransactionState handleTabChange={handleTabChange} />;
    if (recentTransactions.length === 0) return <EmptyTransactionState handleTabChange={handleTabChange} />;
    return (
      <div className="space-y-3">
        {recentTransactions.map((tx) => (
          <motion.div key={tx.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="bg-white p-4 rounded-lg shadow-sm">
            <div className="flex items-start justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center text-amber-800 font-medium">{tx.initials}</div>
                <div>
                  <p className="font-medium text-amber-900">{tx.title}</p>
                  <p className="text-xs text-amber-600">{tx.date}</p>
                </div>
              </div>
              <div className="text-right flex flex-col items-end">
                <p className={`font-semibold ${tx.type === "incoming" ? "text-green-600" : "text-amber-700"}`}>
                  {tx.type === "incoming" ? "+" : "-"}{tx.amount}
                </p>
                <div className="mt-1"><PaymentStatusBadge status={tx.paymentStatus} /></div>
              </div>
            </div>
          </motion.div>
        ))}
        <div className="flex justify-center mt-2 pb-2">
          <button onClick={refetchTransactions} className="flex items-center gap-1.5 text-amber-500/70 text-xs py-1 px-3 rounded-full transition-colors hover:text-amber-600">
            <RefreshCw className={`h-3 w-3 ${isProfileFetching ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <ProtectedRoute>
      <div className="flex flex-col h-screen bg-amber-50">

        {/* ── Top Navigation ── */}
        <div className="px-4 py-3 bg-gradient-to-r from-amber-600 to-amber-500 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 min-w-0 flex-1 mr-2">
              <div id="tour-avatar" className="w-9 h-9 rounded-full bg-white/20 flex-shrink-0 flex items-center justify-center relative">
                <Image
                  onClick={() => handleTabChange("userProfile")}
                  src={formatGoogleDriveImage(imageUrl)}
                  alt="avatar"
                  width={36} height={36}
                  className="w-full h-full object-cover rounded-full cursor-pointer"
                />
                {/* Camera icon only shows when tour is done and pic sheet isn't already active */}
                {tourDone && activeSheet !== "profilePic" && (
                  <button type="button" onClick={handleOpenPicSheet}
                    className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-amber-300 flex items-center justify-center border border-amber-600"
                    title="Update profile photo">
                    <Camera className="h-2.5 w-2.5 text-amber-900" />
                  </button>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs text-white/70 leading-none">Welcome</p>
                <p className="font-semibold text-sm leading-tight truncate max-w-[110px]">{firstName || "User"}</p>
              </div>
            </div>

            <div className="flex items-center space-x-3 flex-shrink-0">
              <div id="tour-bell" className="relative">
                <Bell className="h-5 w-5 cursor-pointer" onClick={() => router.push("/home/notification")} />
                {unreadCount > 0 && (
                  <span className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full text-[9px] font-bold min-w-[16px] h-4 px-0.5 flex items-center justify-center">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </div>
              <div id="tour-switch" className="relative" ref={dropdownRef}>
                <button
                  onClick={() => { setIsDropdownOpen(!isDropdownOpen); handleSwitchInteraction(); }}
                  className="flex items-center space-x-1 text-white hover:bg-amber-600 px-2.5 py-1.5 rounded relative overflow-hidden"
                  disabled={isMerchantNavLoading}
                >
                  <AttentionAnimation isVisible={showPulseAnimation} duration={2} />
                  <span className="relative z-10 text-sm">{userType}</span>
                  {isMerchantNavLoading
                    ? <RefreshCw className="h-3.5 w-3.5 relative z-10 animate-spin" />
                    : <ChevronDown className="h-3.5 w-3.5 relative z-10" />}
                </button>
                <AnimatePresence>
                  {isDropdownOpen && (
                    <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}
                      className="absolute right-0 mt-2 w-48 bg-white rounded-md shadow-lg py-1 z-10">
                      <button onClick={() => { setUserType("Merchant"); setIsDropdownOpen(false); handleSwitchInteraction(); moveToMerchant(); }}
                        className="block px-4 py-2 text-sm text-gray-700 hover:bg-amber-50 w-full text-left" disabled={isMerchantNavLoading}>
                        {isMerchantNavLoading ? <span className="flex items-center gap-2"><RefreshCw className="h-3 w-3 animate-spin" /> Checking…</span> : "Merchant"}
                      </button>
                      <button onClick={() => { setUserType("Client"); setIsDropdownOpen(false); handleSwitchInteraction(); }}
                        className="block px-4 py-2 text-sm text-gray-700 hover:bg-amber-50 w-full text-left">Client</button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>

        {/* ── Main Content ── */}
        <div className="flex-1 overflow-auto">
          <div id="tour-wallet">
            <WalletBalanceCard balance={walletBalance} isVisible={isBalanceVisible} onToggleVisibility={toggleBalanceVisibility} onRefresh={handleManualRefresh} isRefreshing={isProfileFetching} />
          </div>

          <div id="tour-order" className="px-4 pb-3 pt-1">
            <div style={{ display: "flex", gap: 10, alignItems: "stretch" }}>
              {/* ── Normal Cash Withdrawal Card ── */}
              <motion.button whileTap={{ scale: 0.97 }} onClick={() => handleTabChange("p2p")}
                style={{
                  flex: 1, position: "relative", overflow: "hidden", borderRadius: 18,
                  background: "linear-gradient(135deg, #92400e 0%, #b45309 40%, #d97706 100%)",
                  border: "none", cursor: "pointer", padding: 0, textAlign: "left",
                  boxShadow: "0 4px 18px rgba(146,64,14,0.22)",
                  display: "flex", flexDirection: "column",
                }}>
                <motion.div className="absolute inset-0 -skew-x-12 pointer-events-none"
                  style={{ background: "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.12) 50%, transparent 100%)" }}
                  initial={{ x: "-100%" }} animate={{ x: "220%" }} transition={{ duration: 1.6, delay: 0.4, ease: "easeInOut" }} />
                <div style={{ position: "absolute", inset: 0, pointerEvents: "none", backgroundImage: "radial-gradient(circle at 88% 18%, rgba(255,255,255,0.18) 0%, transparent 50%)" }} />
                <div style={{ position: "relative", zIndex: 1, padding: "18px 14px", display: "flex", flexDirection: "column", height: "100%" }}>
                  <div style={{ width: 38, height: 38, borderRadius: 12, background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.25)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 12 }}>
                    <ShoppingBag className="h-4.5 w-4.5 text-white" style={{ width: 18, height: 18 }} />
                  </div>
                  <p style={{ margin: 0, fontSize: 14, fontWeight: 800, color: "#fff", lineHeight: 1.25 }}>Cash Withdrawal</p>
                  <p style={{ margin: "4px 0 14px", fontSize: 11, color: "rgba(255,255,255,0.65)", lineHeight: 1.4 }}>Fast P2P withdrawal</p>
                  <div style={{ marginTop: "auto", display: "inline-flex", alignItems: "center", gap: 4, padding: "5px 10px", borderRadius: 99, background: "rgba(255,255,255,0.18)", border: "1px solid rgba(255,255,255,0.28)", fontSize: 11, fontWeight: 700, color: "#fff", width: "fit-content" }}>
                    <Zap style={{ width: 11, height: 11 }} /><span>Begin</span><ArrowRight style={{ width: 11, height: 11 }} />
                  </div>
                </div>
              </motion.button>

              {/* ── Special Withdrawal Card — mint currency bundles (your own image, with SVG fallback) ── */}
              <SpecialWithdrawalCard onClick={() => handleTabChange("specialWithdrawal")} />
            </div>
          </div>

          <LiveActivityTicker />

          <div id="tour-transactions" className="p-4">
            <div className="flex justify-between items-center mb-3">
              <h2 className="text-lg font-semibold text-amber-900">Recent Transactions</h2>
              {recentTransactions.length > 0 && (
                <button onClick={() => router.push("/history")} className="text-sm text-amber-600 hover:text-amber-700">View All</button>
              )}
            </div>
            {renderTransactionsSection()}
          </div>
        </div>

        {/* ── Sheet queue — only renders after tour is done ── */}
        <AnimatePresence mode="wait">
          {tourDone && activeSheet === "profileInfo" && (
            <ProfileInfoSheet
              key="profileInfo"
              missingDOB={missingFields.dob}
              missingPhone={missingFields.phone}
              onClose={handleCloseInfoSheet}
              onAction={handleInfoAction}
            />
          )}
          {tourDone && activeSheet === "profilePic" && (
            <ProfilePictureSheet
              key="profilePic"
              accessToken={accessToken}
              onClose={handleClosePicSheet}
              onUploaded={handleProfileUploaded}
            />
          )}
        </AnimatePresence>

        {/* ── Spotlight onboarding tour ── */}
        <AnimatePresence>
          {showTour && <SpotlightTour onFinish={handleFinishTour} />}
        </AnimatePresence>

        <div id="tour-bottomnav">
          <BottomNav handleTabChangeP={handleTabChange} activeTabP={activeTab} pendingP={numberOfOrder} />
        </div>
      </div>
    </ProtectedRoute>
  );
};

export default MobileApp;