import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { User, Upload, CheckCircle2, Trophy, CreditCard, Crop } from "lucide-react";
import { api, extractErrorMessage, formatCurrency, resolveMediaUrl } from "../services/api";
import { Tournament } from "../types";
import { MainLayout } from "../layouts/MainLayout";
import { ImageCropModal } from "../components/ImageCropModal";

const RequiredStar = () => (
  <span className="text-red-600 font-bold ml-0.5" aria-hidden="true">
    *
  </span>
);

export const PlayerRegisterPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [receipt, setReceipt] = useState<any>(null);

  const [form, setForm] = useState({
    full_name: "",
    age: "",
    phone: "",
    email: "",
    city: "",
    role: "",
    batting_style: "",
    bowling_style: "",
    category: "",
    transaction_id: "",
  });

  const [rawCropFile, setRawCropFile] = useState<File | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    api
      .get<Tournament>(`/public/registration/player/${token}/`)
      .then((res) => setTournament(res.data))
      .catch(() => setError("Invalid or expired player registration link."))
      .finally(() => setLoading(false));
  }, [token]);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] || null;
    e.target.value = "";
    if (f) {
      setRawCropFile(f);
    }
  };

  const validateForm = (): boolean => {
    const errs: Record<string, string> = {};
    if (!form.full_name.trim()) errs.full_name = "Player name is required.";
    if (!photoFile) errs.photo = "Player photo is required.";
    const ageNum = Number(form.age);
    if (!form.age.trim() || Number.isNaN(ageNum) || ageNum < 8 || ageNum > 75) {
      errs.age = "Enter a valid numeric age (8–75).";
    }
    if (!form.phone.trim() || form.phone.replace(/\D/g, "").length < 8) {
      errs.phone = "Enter a valid phone number.";
    }
    if (!form.email.trim() || !form.email.includes("@")) {
      errs.email = "Enter a valid email address.";
    }
    if (!form.city.trim()) errs.city = "City is required.";
    if (!form.role) errs.role = "Please select a player role.";
    if (!form.batting_style) errs.batting_style = "Please select a batting hand.";
    if (!form.bowling_style) errs.bowling_style = "Please select a bowling style.";
    if ((tournament?.registration_fee ?? 0) > 0 && form.transaction_id.trim().length < 4) {
      errs.transaction_id = "Payment Transaction ID / UTR is mandatory.";
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setError("Please fill in all mandatory fields marked with *.");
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
      fd.append("email", form.email.trim());
      fd.append("city", form.city.trim());
      fd.append("role", form.role);
      fd.append("batting_style", form.batting_style);
      fd.append("bowling_style", form.bowling_style);
      if (form.category) fd.append("category", form.category);
      fd.append("transaction_id", form.transaction_id.trim());
      if (photoFile) fd.append("photo", photoFile);

      const res = await api.post(`/public/register/player/${token}/`, fd);
      setReceipt(res.data);
    } catch (err: any) {
      setError(extractErrorMessage(err, "Player registration failed."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MainLayout>
      <div className="max-w-2xl mx-auto px-4 py-10">
        {loading ? (
          <div className="text-center py-12 text-slate-600 font-medium">
            Loading player registration form...
          </div>
        ) : !tournament ? (
          <div className="surface-card rounded-2xl p-8 text-center text-red-600 font-medium">
            {error}
          </div>
        ) : receipt ? (
          <div className="surface-elevated rounded-2xl p-8 text-center border-emerald-200">
            <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8 text-emerald-600" />
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-4">
              Registration Submitted!
            </h1>
            <p className="text-sm text-slate-600 mt-2">{receipt.detail}</p>

            <div className="mt-6 bg-slate-50 border border-slate-200 rounded-xl p-5 text-sm space-y-2 text-left max-w-md mx-auto">
              <div className="flex justify-between">
                <span className="text-slate-500">Player Name:</span>
                <strong className="text-slate-900">{receipt.player.full_name}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Player Serial:</span>
                <strong className="text-teal-700 font-mono">{receipt.player.player_code}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Registration ID:</span>
                <strong className="text-teal-700 font-mono">
                  {receipt.payment.registration_id}
                </strong>
              </div>
              {receipt.payment.transaction_id && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Transaction ID:</span>
                  <strong className="text-slate-900 font-mono">
                    {receipt.payment.transaction_id}
                  </strong>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Registration Fee:</span>
                <strong className="text-slate-900">
                  {formatCurrency(receipt.payment.amount, tournament.currency_symbol)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Status:</span>
                <strong className="text-amber-700">{receipt.payment.status}</strong>
              </div>
            </div>

            <div className="mt-6 flex justify-center">
              <Link
                to="/registration-status"
                className="px-6 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm transition"
              >
                Check Registration Status
              </Link>
            </div>
          </div>
        ) : (
          <div className="surface-elevated rounded-2xl p-6 sm:p-8">
            <div className="flex items-center justify-between gap-4 pb-5 border-b border-slate-200 flex-wrap">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
                  <Trophy className="w-6 h-6 text-teal-700" />
                </div>
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-teal-700">
                    Player Registration
                  </div>
                  <h1 className="font-display text-2xl font-bold text-slate-900">
                    {tournament.name}
                  </h1>
                  <p className="text-xs text-slate-500">{tournament.season}</p>
                </div>
              </div>
              {tournament.registration_fee > 0 && (
                <div className="px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-right">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                    Registration Fee
                  </div>
                  <div className="font-display text-xl font-extrabold text-slate-900">
                    {formatCurrency(tournament.registration_fee, tournament.currency_symbol)}
                  </div>
                </div>
              )}
            </div>

            <p className="mt-4 text-xs text-slate-500">
              Fields marked with <span className="text-red-600 font-bold">*</span> are mandatory.
            </p>

            {error && (
              <div className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 font-medium">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
              {/* Player Photo Upload with Crop */}
              <div>
                <label className="field-label">
                  Player Photo <RequiredStar />
                </label>
                <div className="flex items-center gap-4">
                  <div className="w-24 aspect-[3/4] rounded-xl bg-slate-100 border-2 border-dashed border-slate-300 flex items-center justify-center overflow-hidden shrink-0">
                    {photoPreview ? (
                      <img
                        src={photoPreview}
                        alt="Cropped player portrait"
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <User className="w-8 h-8 text-slate-400" />
                    )}
                  </div>
                  <div>
                    <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-sm font-semibold text-teal-800 cursor-pointer transition">
                      {photoPreview ? <Crop className="w-4 h-4" /> : <Upload className="w-4 h-4" />}
                      {photoPreview ? "Change & Crop Photo" : "Upload & Crop Photo"}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoSelect}
                        className="hidden"
                      />
                    </label>
                    <p className="text-xs text-slate-500 mt-1.5">
                      Clear portrait photo — you can zoom & crop before saving.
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
                    Phone Number <RequiredStar />
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    value={form.phone}
                    onChange={(e) => {
                      setForm({ ...form, phone: e.target.value.replace(/[^\d+ ]/g, "") });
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
                    Email Address <RequiredStar />
                  </label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => {
                      setForm({ ...form, email: e.target.value });
                      setFieldErrors({ ...fieldErrors, email: "" });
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

              {/* Cricket Role & Hand / Style (NO Default Selection!) */}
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

              {tournament.categories.length > 0 && (
                <div>
                  <label className="field-label">Category (Optional)</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="field-input"
                  >
                    <option value="">Select Category (Optional)</option>
                    {tournament.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} — Base {formatCurrency(c.base_price, tournament.currency_symbol)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Payment Details + Mandatory Transaction ID */}
              {tournament.registration_fee > 0 && (
                <div className="p-5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-amber-900">
                    <CreditCard className="w-4 h-4 text-amber-700" /> Registration Fee Payment
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-5">
                    {tournament.payment_qr_code && (
                      <div className="w-40 h-40 rounded-xl bg-white p-2 border border-amber-300 shrink-0 shadow-xs">
                        <img
                          src={resolveMediaUrl(tournament.payment_qr_code) || ""}
                          alt="Scan QR to Pay"
                          className="w-full h-full object-contain"
                        />
                      </div>
                    )}
                    <div className="space-y-1.5 text-sm text-slate-700 flex-1">
                      <p>
                        Registration Fee:{" "}
                        <strong className="text-slate-900">
                          {formatCurrency(tournament.registration_fee, tournament.currency_symbol)}
                        </strong>
                      </p>
                      <p>
                        GPay / PhonePe / Paytm Number:{" "}
                        <strong className="text-slate-900 font-mono text-base">
                          {tournament.payment_phone || "8919910279"}
                        </strong>
                      </p>
                      {tournament.payment_upi_id && (
                        <p>
                          UPI ID:{" "}
                          <strong className="text-teal-800 font-mono">
                            {tournament.payment_upi_id}
                          </strong>
                        </p>
                      )}
                      <p className="text-xs text-slate-600 pt-1">
                        {tournament.payment_instructions ||
                          "Complete payment via GPay / PhonePe / Paytm to the number or QR code above, then enter your Transaction ID / UTR below."}
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="field-label">
                      Transaction ID / UTR Number <RequiredStar />
                    </label>
                    <input
                      type="text"
                      required
                      value={form.transaction_id}
                      onChange={(e) => {
                        setForm({ ...form, transaction_id: e.target.value });
                        setFieldErrors({ ...fieldErrors, transaction_id: "" });
                      }}
                      placeholder="Enter UPI Transaction ID / UTR (letters & numbers allowed)"
                      className="field-input bg-white"
                    />
                    {fieldErrors.transaction_id && (
                      <p className="text-xs text-red-600 font-medium mt-1">
                        {fieldErrors.transaction_id}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-display font-bold text-base shadow-sm transition disabled:opacity-50"
              >
                {submitting ? "Submitting Registration..." : "Submit Player Registration"}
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
        title="Crop Player Photo"
        onCancel={() => setRawCropFile(null)}
        onConfirm={(croppedFile, previewUrl) => {
          setPhotoFile(croppedFile);
          setPhotoPreview(previewUrl);
          setFieldErrors({ ...fieldErrors, photo: "" });
          setRawCropFile(null);
        }}
      />
    </MainLayout>
  );
};
