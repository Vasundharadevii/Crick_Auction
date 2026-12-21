import React, { useCallback, useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  User,
  Upload,
  CheckCircle2,
  Trophy,
  CreditCard,
  Image as ImageIcon,
  Crop,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import {
  api,
  CRICKET_PLAYER_FALLBACK,
  extractErrorMessage,
  formatCurrency,
  resolveMediaUrl,
} from "../services/api";
import { Tournament } from "../types";
import { MainLayout } from "../layouts/MainLayout";
import { ImageCropModal } from "../components/ImageCropModal";
import { compressImage } from "../utils/imageCompress";
import { HelpContactsBox, TournamentBanner } from "../components/shared/TournamentInfo";

const tshirtLabel = (size?: string) => (size === "XXXL" ? "3XL" : size || "");

const RequiredStar = () => (
  <span className="text-red-600 font-bold ml-0.5" aria-hidden="true">
    *
  </span>
);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const PlayerRegisterPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [receipt, setReceipt] = useState<any>(null);
  const [alreadyRegistered, setAlreadyRegistered] = useState<any>(null);
  const [checkingEmail, setCheckingEmail] = useState(false);

  const [form, setForm] = useState({
    full_name: "",
    age: "",
    phone: "",
    email: "",
    city: "",
    role: "",
    batting_style: "",
    bowling_style: "",
    tshirt_size: "",
    jersey_number: "",
  });

  // Player photo upload with optional interactive portrait crop
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [rawCropFile, setRawCropFile] = useState<File | null>(null);

  // Mandatory Payment Screenshot upload
  const [paymentScreenshot, setPaymentScreenshot] = useState<File | null>(null);
  const [paymentScreenshotPreview, setPaymentScreenshotPreview] = useState<string | null>(null);

  const checkExistingByEmail = useCallback(
    async (emailToCheck: string) => {
      const clean = emailToCheck.trim().toLowerCase();
      if (!token || !clean || !EMAIL_REGEX.test(clean)) return;
      setCheckingEmail(true);
      try {
        const res = await api.get(
          `/public/registration/player/${token}/check-email/?email=${encodeURIComponent(clean)}`
        );
        if (res.data?.registered && res.data?.player) {
          setAlreadyRegistered(res.data.player);
          try {
            localStorage.setItem(`cricbid_reg_email_${token}`, clean);
          } catch {
            // ignore
          }
        }
      } catch {
        // non-fatal
      } finally {
        setCheckingEmail(false);
      }
    },
    [token]
  );

  useEffect(() => {
    if (!token) return;
    api
      .get<Tournament>(`/public/registration/player/${token}/`)
      .then((res) => setTournament(res.data))
      .catch(() => setError("Invalid or expired player registration link."))
      .finally(() => setLoading(false));

    try {
      const savedEmail = localStorage.getItem(`cricbid_reg_email_${token}`);
      if (savedEmail) {
        checkExistingByEmail(savedEmail);
      }
    } catch {
      // ignore
    }
  }, [token, checkExistingByEmail]);

  const handleDirectPhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] || null;
    e.target.value = "";
    if (!f) return;
    setPhotoFile(f);
    const reader = new FileReader();
    reader.onload = () => setPhotoPreview(String(reader.result || ""));
    reader.readAsDataURL(f);
    setFieldErrors((prev) => ({ ...prev, photo: "" }));
  };

  const handlePaymentScreenshotSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] || null;
    e.target.value = "";
    if (!f) return;
    setPaymentScreenshot(f);
    const reader = new FileReader();
    reader.onload = () => setPaymentScreenshotPreview(String(reader.result || ""));
    reader.readAsDataURL(f);
    setFieldErrors((prev) => ({ ...prev, payment_screenshot: "" }));
  };

  const validateForm = (): boolean => {
    const errs: Record<string, string> = {};
    if (!form.full_name.trim()) errs.full_name = "Player name is required.";
    if (!photoFile) errs.photo = "Player photo is mandatory.";

    const ageNum = Number(form.age);
    if (!form.age.trim() || Number.isNaN(ageNum) || ageNum < 8 || ageNum > 75) {
      errs.age = "Enter a valid numeric age (8–75).";
    }

    // Strict 10-digit numeric phone validation
    const cleanPhone = form.phone.trim();
    if (!/^\d{10}$/.test(cleanPhone)) {
      errs.phone = "Phone number must be exactly 10 digits (numbers only).";
    }

    // Email is OPTIONAL; validate format only when provided
    const cleanEmail = form.email.trim();
    if (cleanEmail && !EMAIL_REGEX.test(cleanEmail)) {
      errs.email = "Enter a valid email address or leave it empty.";
    }

    if (!form.city.trim()) errs.city = "City is required.";
    if (!form.role) errs.role = "Please select a player role.";
    if (!form.batting_style) errs.batting_style = "Please select a batting hand.";
    if (!form.bowling_style) errs.bowling_style = "Please select a bowling style.";
    if (!form.tshirt_size) errs.tshirt_size = "Please select a T-shirt size.";
    if (!/^\d{1,3}$/.test(form.jersey_number.trim())) {
      errs.jersey_number = "Enter a jersey number (1–3 digits).";
    }

    // Mandatory Payment Screenshot
    if (!paymentScreenshot) {
      errs.payment_screenshot = "Payment screenshot / proof photo is mandatory.";
    }

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setError("Please complete all mandatory fields marked with * and fix any validation errors.");
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !tournament) return;
    setError("");
    if (!validateForm()) return;

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("full_name", form.full_name.trim());
      fd.append("age", form.age.trim());
      fd.append("phone", form.phone.trim());
      if (form.email.trim()) fd.append("email", form.email.trim());
      fd.append("city", form.city.trim());
      fd.append("role", form.role);
      fd.append("batting_style", form.batting_style);
      fd.append("bowling_style", form.bowling_style);
      fd.append("tshirt_size", form.tshirt_size);
      fd.append("jersey_number", form.jersey_number.trim());
      const [photoUpload, screenshotUpload] = await Promise.all([
        photoFile ? compressImage(photoFile, 1200, 0.85) : Promise.resolve(null),
        paymentScreenshot ? compressImage(paymentScreenshot, 1600, 0.85) : Promise.resolve(null),
      ]);
      if (photoUpload) fd.append("photo", photoUpload);
      if (screenshotUpload) fd.append("payment_screenshot", screenshotUpload);

      const res = await api.post(`/public/register/player/${token}/`, fd);
      setReceipt(res.data);
      try {
        const lookupCode =
          res.data?.player?.registration_code || res.data?.payment?.registration_id || form.phone.trim();
        if (form.email.trim()) {
          localStorage.setItem(`cricbid_reg_email_${token}`, form.email.trim().toLowerCase());
        }
        localStorage.setItem(
          "cricbid_last_registration",
          JSON.stringify({
            q: lookupCode,
            token,
            tournamentName: tournament.name,
            playerName: res.data?.player?.full_name || form.full_name.trim(),
          })
        );
      } catch {
        // ignore storage quota errors
      }
    } catch (err: any) {
      if (err?.response?.status === 409 && err?.response?.data?.already_registered && err?.response?.data?.player) {
        setAlreadyRegistered(err.response.data.player);
        try {
          if (form.email.trim()) {
            localStorage.setItem(`cricbid_reg_email_${token}`, form.email.trim().toLowerCase());
          }
        } catch {
          // ignore
        }
        setError("");
      } else {
        setError(extractErrorMessage(err, "Player registration failed."));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MainLayout>
      <div className="w-full max-w-4xl mx-auto px-3 sm:px-5 lg:px-6 py-8">
        {loading ? (
          <div className="text-center py-12 text-slate-600 font-medium">
            Loading player registration form...
          </div>
        ) : !tournament ? (
          <div className="surface-card rounded-2xl p-8 text-center text-red-600 font-medium">
            {error}
          </div>
        ) : alreadyRegistered ? (
          <div
            data-testid="already-registered-card"
            className="surface-elevated rounded-2xl p-6 sm:p-8 text-center border border-blue-200"
          >
            <TournamentBanner
              tournament={tournament}
              maxHeightClass="max-h-[50vh]"
              className="-mx-6 -mt-6 sm:-mx-8 sm:-mt-8 mb-5 rounded-t-2xl border-b border-slate-200"
            />
            <div className="w-14 h-14 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center mx-auto">
              <AlertCircle className="w-8 h-8 text-blue-700" />
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0f2147] mt-4">
              You have already registered for this tournament.
            </h1>
            <p className="text-sm text-slate-600 mt-1.5 max-w-lg mx-auto">
              Duplicate registrations with the same email address are not allowed for{" "}
              <strong className="text-[#0f2147]">{tournament.name}</strong>. Your registration
              details are shown below.
            </p>

            {/* Player Photo + Clear Status Badges */}
            <div className="mt-5 flex flex-col items-center gap-3">
              <div className="w-24 h-28 rounded-xl overflow-hidden border-2 border-blue-200 bg-slate-100 shadow-sm">
                <img
                  src={resolveMediaUrl(alreadyRegistered.photo) || CRICKET_PLAYER_FALLBACK}
                  alt={alreadyRegistered.full_name}
                  className="w-full h-full object-cover object-top"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.src !== CRICKET_PLAYER_FALLBACK) {
                      img.src = CRICKET_PLAYER_FALLBACK;
                    }
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <span
                  className={`px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider border ${
                    alreadyRegistered.registration_status === "REJECTED"
                      ? "bg-rose-50 border-rose-300 text-rose-800"
                      : "bg-emerald-50 border-emerald-300 text-emerald-800"
                  }`}
                >
                  {alreadyRegistered.registration_status === "REJECTED"
                    ? "Registration Not Accepted"
                    : "Registration Successful"}
                </span>
                {["PAID", "MANUALLY_VERIFIED"].includes(alreadyRegistered.payment_status) && (
                  <span className="px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider border bg-emerald-50 border-emerald-300 text-emerald-800">
                    Payment Received
                  </span>
                )}
              </div>
            </div>

            <div className="mt-5 bg-slate-50 border border-slate-200 rounded-xl p-5 text-sm space-y-2 text-left max-w-lg mx-auto">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Tournament:</span>
                <strong className="text-slate-900 text-right">{tournament.name}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Player Name:</span>
                <strong className="text-slate-900">{alreadyRegistered.full_name}</strong>
              </div>
              {alreadyRegistered.email && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 shrink-0">Registered Email:</span>
                  <strong className="text-slate-900 break-all text-right">
                    {alreadyRegistered.email}
                  </strong>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Player Serial:</span>
                <strong className="text-blue-700 font-mono">{alreadyRegistered.player_code}</strong>
              </div>
              {alreadyRegistered.registration_code && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Registration Code:</span>
                  <strong className="text-blue-800 font-mono">
                    {alreadyRegistered.registration_code}
                  </strong>
                </div>
              )}
              {(alreadyRegistered.jersey_number || alreadyRegistered.tshirt_size) && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Jersey No. / T-Shirt Size:</span>
                  <strong className="text-slate-900">
                    {alreadyRegistered.jersey_number ? `#${alreadyRegistered.jersey_number}` : "—"}
                    {" / "}
                    {tshirtLabel(alreadyRegistered.tshirt_size) || "—"}
                  </strong>
                </div>
              )}
              {alreadyRegistered.auction_status === "SOLD" && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Auction Result:</span>
                  <strong className="text-emerald-800">
                    SOLD
                    {alreadyRegistered.sold_to_team ? ` to ${alreadyRegistered.sold_to_team}` : ""}
                  </strong>
                </div>
              )}
            </div>
            <HelpContactsBox
              contacts={tournament.help_contacts}
              className="mt-5 max-w-lg mx-auto text-left"
            />

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={checkingEmail}
                onClick={() => checkExistingByEmail(alreadyRegistered.email || "")}
                className="px-5 py-2.5 rounded-lg btn-primary text-sm inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${checkingEmail ? "animate-spin" : ""}`} />
                {checkingEmail ? "Refreshing..." : "Refresh"}
              </button>
              <Link
                to={`/registration-status?q=${encodeURIComponent(
                  alreadyRegistered.registration_code || alreadyRegistered.email || ""
                )}&token=${encodeURIComponent(token || "")}`}
                className="px-5 py-2.5 rounded-lg btn-secondary text-sm"
              >
                View My Registration
              </Link>
              <button
                type="button"
                onClick={() => {
                  setAlreadyRegistered(null);
                  try {
                    localStorage.removeItem(`cricbid_reg_email_${token}`);
                  } catch {
                    // ignore
                  }
                }}
                className="text-xs font-semibold text-blue-700 hover:underline px-2 py-1"
              >
                Register with a different email?
              </button>
            </div>
          </div>
        ) : receipt ? (
          <div className="surface-elevated rounded-2xl p-6 sm:p-8 text-center border-emerald-200">
            <TournamentBanner
              tournament={tournament}
              maxHeightClass="max-h-[50vh]"
              className="-mx-6 -mt-6 sm:-mx-8 sm:-mt-8 mb-5 rounded-t-2xl border-b border-slate-200"
            />
            <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8 text-emerald-600" />
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-4">
              Registration Successful!
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Thank you, {receipt.player.full_name}. You are registered for{" "}
              <strong className="text-slate-900">{tournament.name}</strong>.
            </p>

            <div className="mt-4 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-extrabold uppercase tracking-wider">
              <CheckCircle2 className="w-3.5 h-3.5" /> Registration Successful
            </div>

            <div className="mt-5 bg-slate-50 border border-slate-200 rounded-xl p-5 text-sm space-y-2 text-left max-w-lg mx-auto">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Tournament:</span>
                <strong className="text-slate-900 text-right">{tournament.name}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Player Name:</span>
                <strong className="text-slate-900">{receipt.player.full_name}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Player Serial:</span>
                <strong className="text-blue-700 font-mono">{receipt.player.player_code}</strong>
              </div>
              {receipt.player.registration_code && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Registration Code:</span>
                  <strong className="text-blue-800 font-mono">
                    {receipt.player.registration_code}
                  </strong>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Payment Reference ID:</span>
                <strong className="text-blue-700 font-mono">
                  {receipt.payment.registration_id}
                </strong>
              </div>
              {receipt.payment.transaction_id && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Transaction ID:</span>
                  <strong className="text-slate-900 font-mono">
                    {receipt.payment.transaction_id}
                  </strong>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Jersey Number:</span>
                <strong className="text-slate-900">#{receipt.player.jersey_number}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">T-Shirt Size:</span>
                <strong className="text-slate-900">{tshirtLabel(receipt.player.tshirt_size)}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Payment Screenshot:</span>
                <strong className="text-emerald-700">Received</strong>
              </div>
            </div>

            <p className="text-xs text-slate-500 mt-4">
              Save your Registration Code to view your registration details anytime.
            </p>
            <HelpContactsBox
              contacts={tournament.help_contacts}
              className="mt-4 max-w-lg mx-auto text-left"
            />

            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <Link
                to={`/registration-status?q=${encodeURIComponent(
                  receipt.player.registration_code || receipt.payment.registration_id
                )}&token=${encodeURIComponent(token || "")}`}
                className="px-6 py-2.5 rounded-lg btn-primary text-sm"
              >
                View My Registration
              </Link>
              <button
                type="button"
                onClick={() => {
                  const statusUrl = `${window.location.origin}/registration-status?q=${encodeURIComponent(
                    receipt.player.registration_code || receipt.payment.registration_id
                  )}&token=${encodeURIComponent(token || "")}`;
                  navigator.clipboard.writeText(statusUrl).catch(() => {});
                  alert("Registration link copied!");
                }}
                className="px-5 py-2.5 rounded-lg btn-secondary text-sm"
              >
                Copy Link
              </button>
            </div>
          </div>
        ) : (
          <div className="surface-elevated rounded-2xl p-6 sm:p-8">
            <TournamentBanner
              tournament={tournament}
              className="-mx-6 -mt-6 sm:-mx-8 sm:-mt-8 mb-5 rounded-t-2xl border-b border-slate-200"
            />
            <div className="flex items-center justify-between gap-4 pb-5 border-b border-slate-200 flex-wrap">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-xl bg-white border-2 border-amber-400 p-1 flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
                  {resolveMediaUrl(tournament.logo) ? (
                    <img
                      src={resolveMediaUrl(tournament.logo) || ""}
                      alt={tournament.name}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <Trophy className="w-7 h-7 text-[#163d8a]" />
                  )}
                </div>
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-blue-700">
                    Player Registration
                  </div>
                  <h1 className="font-display text-2xl font-bold text-slate-900">
                    {tournament.name}
                  </h1>
                  <p className="text-xs text-slate-500">{tournament.season}</p>
                </div>
              </div>

              {tournament.registration_fee > 0 && (
                <div className="px-4 py-2 rounded-xl surface-gold text-right">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                    Registration Fee
                  </div>
                  <div className="font-display text-xl font-extrabold text-slate-900">
                    {formatCurrency(tournament.registration_fee, tournament.currency_symbol)}
                  </div>
                </div>
              )}
            </div>

            <p className="mt-4 text-xs text-slate-600">
              Fields marked with <span className="text-red-600 font-bold">*</span> are mandatory.
              Player category (Star, Gold, or Silver) will be assigned by the tournament organizer.
            </p>
            <HelpContactsBox contacts={tournament.help_contacts} className="mt-4" />

            {error && (
              <div className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 font-medium">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
              {/* Direct Player Photo Upload (NO crop tool during initial registration) */}
              <div>
                <label className="field-label">
                  Player Photo <RequiredStar />
                </label>
                <div className="flex items-center gap-4">
                  <div className="w-24 aspect-[3/4] rounded-xl surface-muted border-2 border-dashed border-slate-300 flex items-center justify-center overflow-hidden shrink-0">
                    {photoPreview ? (
                      <img
                        src={photoPreview}
                        alt="Player preview"
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <User className="w-8 h-8 text-slate-400" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg surface-blue hover:bg-blue-100 text-sm font-semibold text-blue-800 cursor-pointer transition">
                        <Upload className="w-4 h-4" />
                        {photoPreview ? "Change Player Photo" : "Upload Player Photo"}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleDirectPhotoSelect}
                          className="hidden"
                        />
                      </label>
                      {photoFile && (
                        <button
                          type="button"
                          onClick={() => setRawCropFile(photoFile)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-sm font-semibold text-amber-900 transition"
                        >
                          <Crop className="w-4 h-4" />
                          Crop Photo
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1.5">
                      Upload a clear portrait photo (JPG or PNG). You can crop & adjust framing before submitting.
                    </p>
                    {fieldErrors.photo && (
                      <p className="text-xs text-red-600 font-medium mt-1">{fieldErrors.photo}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Personal Information */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="field-label">
                    Player Name <RequiredStar />
                  </label>
                  <input
                    type="text"
                    required
                    value={form.full_name}
                    onChange={(e) => {
                      setForm({ ...form, full_name: e.target.value });
                      setFieldErrors({ ...fieldErrors, full_name: "" });
                    }}
                    placeholder="Enter full name"
                    className="field-input"
                  />
                  {fieldErrors.full_name && (
                    <p className="text-xs text-red-600 mt-1">{fieldErrors.full_name}</p>
                  )}
                </div>

                <div>
                  <label className="field-label">
                    Age <RequiredStar />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={2}
                    required
                    value={form.age}
                    onChange={(e) => {
                      setForm({ ...form, age: e.target.value.replace(/[^\d]/g, "") });
                      setFieldErrors({ ...fieldErrors, age: "" });
                    }}
                    placeholder="e.g. 22"
                    className="field-input"
                  />
                  {fieldErrors.age && (
                    <p className="text-xs text-red-600 mt-1">{fieldErrors.age}</p>
                  )}
                </div>

                <div>
                  <label className="field-label">
                    Phone Number (10 Digits) <RequiredStar />
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]{10}"
                    maxLength={10}
                    required
                    value={form.phone}
                    onChange={(e) => {
                      setForm({
                        ...form,
                        phone: e.target.value.replace(/[^\d]/g, "").slice(0, 10),
                      });
                      setFieldErrors({ ...fieldErrors, phone: "" });
                    }}
                    placeholder="10-digit mobile number"
                    className="field-input"
                  />
                  {fieldErrors.phone && (
                    <p className="text-xs text-red-600 mt-1">{fieldErrors.phone}</p>
                  )}
                </div>

                <div>
                  <label className="field-label">
                    Email Address <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => {
                      setForm({ ...form, email: e.target.value });
                      setFieldErrors({ ...fieldErrors, email: "" });
                    }}
                    onBlur={() => {
                      if (form.email.trim()) {
                        checkExistingByEmail(form.email);
                      }
                    }}
                    placeholder="player@email.com"
                    className="field-input"
                  />
                  {fieldErrors.email && (
                    <p className="text-xs text-red-600 mt-1">{fieldErrors.email}</p>
                  )}
                </div>

                <div>
                  <label className="field-label">
                    City <RequiredStar />
                  </label>
                  <input
                    type="text"
                    required
                    value={form.city}
                    onChange={(e) => {
                      setForm({ ...form, city: e.target.value });
                      setFieldErrors({ ...fieldErrors, city: "" });
                    }}
                    placeholder="Your city"
                    className="field-input"
                  />
                  {fieldErrors.city && (
                    <p className="text-xs text-red-600 mt-1">{fieldErrors.city}</p>
                  )}
                </div>
              </div>

              {/* Cricket Role & Hand / Style (Unselected Defaults) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="field-label">
                    Playing Role <RequiredStar />
                  </label>
                  <select
                    required
                    value={form.role}
                    onChange={(e) => {
                      setForm({ ...form, role: e.target.value });
                      setFieldErrors({ ...fieldErrors, role: "" });
                    }}
                    className="field-input"
                  >
                    <option value="">Select Player Role</option>
                    <option value="BATTER">Batter</option>
                    <option value="BOWLER">Bowler</option>
                    <option value="ALL_ROUNDER">All-Rounder</option>
                    <option value="WICKETKEEPER">Wicketkeeper</option>
                    <option value="WICKETKEEPER_BATTER">Wicketkeeper-Batter</option>
                  </select>
                  {fieldErrors.role && (
                    <p className="text-xs text-red-600 mt-1">{fieldErrors.role}</p>
                  )}
                </div>

                <div>
                  <label className="field-label">
                    Batting Hand <RequiredStar />
                  </label>
                  <select
                    required
                    value={form.batting_style}
                    onChange={(e) => {
                      setForm({ ...form, batting_style: e.target.value });
                      setFieldErrors({ ...fieldErrors, batting_style: "" });
                    }}
                    className="field-input"
                  >
                    <option value="">Select Batting Hand</option>
                    <option value="RIGHT_HAND">Right-Hand Bat</option>
                    <option value="LEFT_HAND">Left-Hand Bat</option>
                  </select>
                  {fieldErrors.batting_style && (
                    <p className="text-xs text-red-600 mt-1">{fieldErrors.batting_style}</p>
                  )}
                </div>

                <div>
                  <label className="field-label">
                    Bowling Style <RequiredStar />
                  </label>
                  <select
                    required
                    value={form.bowling_style}
                    onChange={(e) => {
                      setForm({ ...form, bowling_style: e.target.value });
                      setFieldErrors({ ...fieldErrors, bowling_style: "" });
                    }}
                    className="field-input"
                  >
                    <option value="">Select Bowling Style</option>
                    <option value="NONE">Does Not Bowl</option>
                    <option value="RIGHT_ARM_FAST">Right-Arm Fast</option>
                    <option value="RIGHT_ARM_MEDIUM">Right-Arm Medium</option>
                    <option value="RIGHT_ARM_OFFBREAK">Right-Arm Offbreak</option>
                    <option value="RIGHT_ARM_LEGBREAK">Right-Arm Legbreak</option>
                    <option value="LEFT_ARM_FAST">Left-Arm Fast</option>
                    <option value="LEFT_ARM_MEDIUM">Left-Arm Medium</option>
                    <option value="LEFT_ARM_ORTHODOX">Left-Arm Orthodox</option>
                    <option value="LEFT_ARM_CHINAMAN">Left-Arm Wrist Spin</option>
                  </select>
                  {fieldErrors.bowling_style && (
                    <p className="text-xs text-red-600 mt-1">{fieldErrors.bowling_style}</p>
                  )}
                </div>
              </div>

              {/* T-Shirt Size & Jersey Number */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="field-label">
                    T-Shirt Size <RequiredStar />
                  </label>
                  <select
                    required
                    value={form.tshirt_size}
                    onChange={(e) => {
                      setForm({ ...form, tshirt_size: e.target.value });
                      setFieldErrors({ ...fieldErrors, tshirt_size: "" });
                    }}
                    className="field-input"
                  >
                    <option value="">Select Size</option>
                    <option value="XS">XS</option>
                    <option value="S">S</option>
                    <option value="M">M</option>
                    <option value="L">L</option>
                    <option value="XL">XL</option>
                    <option value="XXL">XXL</option>
                    <option value="XXXL">3XL</option>
                  </select>
                  {fieldErrors.tshirt_size && (
                    <p className="text-xs text-red-600 mt-1">{fieldErrors.tshirt_size}</p>
                  )}
                </div>
                <div>
                  <label className="field-label">
                    Jersey Number <RequiredStar />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={3}
                    required
                    value={form.jersey_number}
                    onChange={(e) => {
                      setForm({ ...form, jersey_number: e.target.value.replace(/[^\d]/g, "").slice(0, 3) });
                      setFieldErrors({ ...fieldErrors, jersey_number: "" });
                    }}
                    placeholder="e.g. 7"
                    className="field-input"
                  />
                  {fieldErrors.jersey_number && (
                    <p className="text-xs text-red-600 mt-1">{fieldErrors.jersey_number}</p>
                  )}
                </div>
              </div>

              {/* Mandatory Payment Details: Scan QR + Payment Screenshot */}
              <div className="p-5 rounded-xl surface-gold space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-amber-900">
                  <CreditCard className="w-4 h-4 text-amber-700" /> Registration Fee Payment
                  (Mandatory)
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-5">
                  {tournament.payment_qr_code && (
                    <div className="w-60 h-60 sm:w-56 sm:h-56 rounded-xl bg-white p-2 border border-amber-300 shrink-0 shadow-xs">
                      <img
                        src={resolveMediaUrl(tournament.payment_qr_code) || ""}
                        alt="Scan QR to Pay"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  )}
                  <div className="space-y-1.5 text-sm text-slate-700 flex-1">
                    {tournament.registration_fee > 0 && (
                      <p className="text-base">
                        Registration Fee:{" "}
                        <strong className="text-slate-900 text-xl font-display">
                          {formatCurrency(tournament.registration_fee, tournament.currency_symbol)}
                        </strong>
                      </p>
                    )}
                    {tournament.payment_phone && (
                      <p>
                        PhonePe / UPI Number:{" "}
                        <strong className="text-slate-900 font-mono text-base">
                          {tournament.payment_phone}
                        </strong>
                      </p>
                    )}
                    {tournament.payment_upi_id && (
                      <p>
                        UPI ID:{" "}
                        <strong className="text-blue-700 font-mono">
                          {tournament.payment_upi_id}
                        </strong>
                      </p>
                    )}
                    <p className="text-xs text-slate-500 pt-1">
                      {tournament.payment_instructions ||
                        "Scan the QR code above with PhonePe (or any UPI app), pay the registration fee, then upload the payment screenshot below."}
                    </p>
                  </div>
                </div>

                {/* Mandatory Payment Screenshot Upload */}
                <div>
                  <label className="field-label">
                    Payment Screenshot / Proof Photo <RequiredStar />
                  </label>
                  <div className="flex items-center gap-4">
                    <div className="w-24 h-24 rounded-xl bg-white border-2 border-dashed border-amber-300 flex items-center justify-center overflow-hidden shrink-0">
                      {paymentScreenshotPreview ? (
                        <img
                          src={paymentScreenshotPreview}
                          alt="Payment proof preview"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="w-7 h-7 text-amber-600" />
                      )}
                    </div>
                    <div>
                      <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white hover:bg-white border border-amber-300 text-sm font-semibold text-amber-900 cursor-pointer transition">
                        <Upload className="w-4 h-4" />
                        {paymentScreenshotPreview
                          ? "Change Payment Screenshot"
                          : "Upload Payment Screenshot"}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handlePaymentScreenshotSelect}
                          className="hidden"
                        />
                      </label>
                      <p className="text-xs text-slate-500 mt-1">
                        Upload the PhonePe / UPI payment success screenshot. Required to submit.
                      </p>
                      {fieldErrors.payment_screenshot && (
                        <p className="text-xs text-red-600 font-medium mt-1">
                          {fieldErrors.payment_screenshot}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || !paymentScreenshot}
                className="w-full py-3 rounded-xl btn-primary font-display font-bold text-base disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting
                  ? "Submitting Registration..."
                  : !paymentScreenshot
                  ? "Upload Payment Screenshot to Submit"
                  : "Submit Player Registration"}
              </button>
            </form>
          </div>
        )}
      </div>

      <ImageCropModal
        open={Boolean(rawCropFile)}
        file={rawCropFile}
        aspectRatio={3 / 4}
        outputWidth={600}
        outputHeight={800}
        shape="rect"
        title="Crop Player Portrait Photo"
        onCancel={() => setRawCropFile(null)}
        onConfirm={(croppedFile, previewUrl) => {
          setPhotoFile(croppedFile);
          setPhotoPreview(previewUrl);
          setRawCropFile(null);
          setFieldErrors((prev) => ({ ...prev, photo: "" }));
        }}
      />
    </MainLayout>
  );
};
