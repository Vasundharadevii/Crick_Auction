import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Shield, Upload, CheckCircle2, Trophy, Crop } from "lucide-react";
import { api, extractErrorMessage, formatCurrency, resolveMediaUrl } from "../services/api";
import { Tournament } from "../types";
import { MainLayout } from "../layouts/MainLayout";
import { ImageCropModal } from "../components/ImageCropModal";
import { HelpContactsBox, TournamentBanner } from "../components/shared/TournamentInfo";

const RequiredStar = () => (
  <span className="text-red-600 font-bold ml-0.5" aria-hidden="true">
    *
  </span>
);

export const TeamRegisterPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [receipt, setReceipt] = useState<any>(null);

  const [form, setForm] = useState({
    name: "",
    short_name: "",
    owner_name: "",
    captain_name: "",
    representative_name: "",
    phone: "",
    email: "",
    city: "",
    additional_details: "",
  });

  const [rawCropFile, setRawCropFile] = useState<File | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    api
      .get<Tournament>(`/public/registration/team/${token}/`)
      .then((res) => setTournament(res.data))
      .catch(() => setError("Invalid or expired team registration link."))
      .finally(() => setLoading(false));
  }, [token]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] || null;
    e.target.value = "";
    if (f) setRawCropFile(f);
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = "Team name is required.";
    if (!form.short_name.trim()) errs.short_name = "Short name (e.g. CSK, MI) is required.";
    if (!logoFile) errs.logo = "Team logo is required.";
    if (!form.owner_name.trim()) errs.owner_name = "Owner name is required.";
    if (!form.city.trim()) errs.city = "City is required.";
    if (!/^\d{10}$/.test(form.phone.trim())) {
      errs.phone = "Contact phone number must be exactly 10 digits (numbers only).";
    }
    if (!form.email.trim() || !form.email.includes("@")) {
      errs.email = "Enter a valid email address.";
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
    if (!token) return;
    setError("");
    if (!validate()) return;

    setSubmitting(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v.trim()));
      if (logoFile) fd.append("logo", logoFile);
      const res = await api.post(`/public/register/team/${token}/`, fd);
      setReceipt(res.data);
    } catch (err: any) {
      setError(extractErrorMessage(err, "Team registration failed."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MainLayout>
      <div className="w-full max-w-4xl mx-auto px-3 sm:px-5 lg:px-6 py-8">
        {loading ? (
          <div className="text-center py-12 text-slate-600">Loading registration portal...</div>
        ) : !tournament ? (
          <div className="surface-card rounded-2xl p-8 text-center text-red-600">{error}</div>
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
              Team Registration Successful!
            </h1>
            <p className="text-sm text-slate-600 mt-2">
              Thank you for registering <strong className="text-slate-900">{receipt.team.name}</strong>{" "}
              for <strong className="text-slate-900">{tournament.name}</strong>.
            </p>
            <div className="mt-6 bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm space-y-1.5 max-w-md mx-auto text-left">
              <div className="flex justify-between">
                <span className="text-slate-500">Team:</span>
                <strong className="text-slate-900">
                  {receipt.team.name} ({receipt.team.short_name})
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Registration Code:</span>
                <strong className="text-blue-700 font-mono">
                  {receipt.team.registration_code}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status:</span>
                <strong className="text-emerald-700">Registration Successful</strong>
              </div>
            </div>
            <HelpContactsBox
              contacts={tournament.help_contacts}
              className="mt-5 max-w-md mx-auto text-left"
            />
            <div className="mt-6 flex justify-center">
              <Link
                to="/registration-status"
                className="px-6 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm"
              >
                View My Registration
              </Link>
            </div>
          </div>
        ) : (
          <div className="surface-elevated rounded-2xl p-6 sm:p-8">
            <TournamentBanner
              tournament={tournament}
              className="-mx-6 -mt-6 sm:-mx-8 sm:-mt-8 mb-5 rounded-t-2xl border-b border-slate-200"
            />
            <div className="flex items-center gap-3.5 pb-5 border-b border-slate-200">
              <div className="w-12 h-12 rounded-xl bg-white border-2 border-amber-400 p-1 flex items-center justify-center overflow-hidden">
                {resolveMediaUrl(tournament.logo) ? (
                  <img
                    src={resolveMediaUrl(tournament.logo) || ""}
                    alt={tournament.name}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <Trophy className="w-6 h-6 text-blue-700" />
                )}
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-blue-700">
                  Team Registration
                </div>
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  {tournament.name}
                </h1>
                <p className="text-xs text-slate-500">
                  {tournament.season} • Team Purse:{" "}
                  {formatCurrency(tournament.settings?.team_purse, tournament.currency_symbol)}
                </p>
              </div>
            </div>

            <HelpContactsBox contacts={tournament.help_contacts} className="mt-4" />
            <p className="mt-4 text-xs text-slate-500">
              Fields marked with <span className="text-red-600 font-bold">*</span> are mandatory.
            </p>

            {error && (
              <div className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 font-medium">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
              {/* Team Logo with Crop */}
              <div>
                <label className="field-label">
                  Team Logo <RequiredStar />
                </label>
                <div className="flex items-center gap-4">
                  <div className="w-20 h-20 rounded-full bg-slate-100 border-2 border-dashed border-slate-300 flex items-center justify-center overflow-hidden shrink-0">
                    {logoPreview ? (
                      <img
                        src={logoPreview}
                        alt="Team Logo"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Shield className="w-8 h-8 text-slate-400" />
                    )}
                  </div>
                  <div>
                    <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-sm font-semibold text-blue-800 cursor-pointer transition">
                      {logoPreview ? <Crop className="w-4 h-4" /> : <Upload className="w-4 h-4" />}
                      {logoPreview ? "Change & Crop Logo" : "Upload & Crop Logo"}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileSelect}
                        className="hidden"
                      />
                    </label>
                    <p className="text-xs text-slate-500 mt-1">
                      Square logo displayed in the live auction footer.
                    </p>
                    {fieldErrors.logo && (
                      <p className="text-xs text-red-600 font-medium mt-1">{fieldErrors.logo}</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="field-label">
                    Team Name <RequiredStar />
                  </label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => {
                      setForm({ ...form, name: e.target.value });
                      setFieldErrors({ ...fieldErrors, name: "" });
                    }}
                    placeholder="e.g. Mumbai Strikers"
                    className="field-input"
                  />
                  {fieldErrors.name && (
                    <p className="text-xs text-red-600 mt-1">{fieldErrors.name}</p>
                  )}
                </div>
                <div>
                  <label className="field-label">
                    Short Name <RequiredStar />
                  </label>
                  <input
                    required
                    maxLength={8}
                    value={form.short_name}
                    onChange={(e) => {
                      setForm({ ...form, short_name: e.target.value.toUpperCase() });
                      setFieldErrors({ ...fieldErrors, short_name: "" });
                    }}
                    placeholder="e.g. MI"
                    className="field-input uppercase"
                  />
                  {fieldErrors.short_name && (
                    <p className="text-xs text-red-600 mt-1">{fieldErrors.short_name}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="field-label">
                    Owner Name <RequiredStar />
                  </label>
                  <input
                    required
                    value={form.owner_name}
                    onChange={(e) => {
                      setForm({ ...form, owner_name: e.target.value });
                      setFieldErrors({ ...fieldErrors, owner_name: "" });
                    }}
                    className="field-input"
                  />
                  {fieldErrors.owner_name && (
                    <p className="text-xs text-red-600 mt-1">{fieldErrors.owner_name}</p>
                  )}
                </div>
                <div>
                  <label className="field-label">City <RequiredStar /></label>
                  <input
                    required
                    value={form.city}
                    onChange={(e) => {
                      setForm({ ...form, city: e.target.value });
                      setFieldErrors({ ...fieldErrors, city: "" });
                    }}
                    className="field-input"
                  />
                  {fieldErrors.city && (
                    <p className="text-xs text-red-600 mt-1">{fieldErrors.city}</p>
                  )}
                </div>
                <div>
                  <label className="field-label">
                    Contact Phone (10 Digits) <RequiredStar />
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
                    Email <RequiredStar />
                  </label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => {
                      setForm({ ...form, email: e.target.value });
                      setFieldErrors({ ...fieldErrors, email: "" });
                    }}
                    className="field-input"
                  />
                  {fieldErrors.email && (
                    <p className="text-xs text-red-600 mt-1">{fieldErrors.email}</p>
                  )}
                </div>
                <div>
                  <label className="field-label">Representative Name</label>
                  <input
                    value={form.representative_name}
                    onChange={(e) => setForm({ ...form, representative_name: e.target.value })}
                    className="field-input"
                  />
                </div>
                <div>
                  <label className="field-label">Captain Name (Optional)</label>
                  <input
                    value={form.captain_name}
                    onChange={(e) => setForm({ ...form, captain_name: e.target.value })}
                    className="field-input"
                  />
                </div>
              </div>

              <div>
                <label className="field-label">Additional Notes</label>
                <textarea
                  rows={2}
                  value={form.additional_details}
                  onChange={(e) => setForm({ ...form, additional_details: e.target.value })}
                  className="field-input"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-display font-bold text-base shadow-sm transition disabled:opacity-50"
              >
                {submitting ? "Submitting Registration..." : "Submit Team Registration"}
              </button>
            </form>
          </div>
        )}
      </div>

      <ImageCropModal
        open={Boolean(rawCropFile)}
        file={rawCropFile}
        aspectRatio={1}
        outputWidth={400}
        outputHeight={400}
        shape="circle"
        title="Crop Team Logo"
        onCancel={() => setRawCropFile(null)}
        onConfirm={(croppedFile, previewUrl) => {
          setLogoFile(croppedFile);
          setLogoPreview(previewUrl);
          setFieldErrors({ ...fieldErrors, logo: "" });
          setRawCropFile(null);
        }}
      />
    </MainLayout>
  );
};
