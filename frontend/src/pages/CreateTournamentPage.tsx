import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Trophy, Upload, Star, Image as ImageIcon, LifeBuoy } from "lucide-react";
import { api, extractErrorMessage } from "../services/api";
import { useAuth } from "../hooks/useAuth";
import { MainLayout } from "../layouts/MainLayout";
import { compressImage } from "../utils/imageCompress";
import { HelpContact } from "../types";
import {
  HelpContactsEditor,
  cleanHelpContacts,
  emptyHelpContact,
  validateHelpContacts,
} from "../components/shared/TournamentInfo";

const RequiredStar = () => <span className="text-red-600 font-bold ml-0.5">*</span>;

export const CreateTournamentPage: React.FC = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login", { replace: true });
      return;
    }
    if (!authLoading && user?.role === "ADMIN") {
      navigate("/admin-portal", { replace: true });
    }
    if (user) {
      setHelpContacts((prev) =>
        prev.length === 1 && !prev[0].phone && !prev[0].name && user.phone
          ? [{ name: user.full_name || user.username || "", phone: String(user.phone).replace(/\D/g, "").slice(-10) }]
          : prev
      );
      setForm((prev) => ({
        ...prev,
        organizer_name: prev.organizer_name || user.full_name || user.username || "",
        organizer_phone: prev.organizer_phone || user.phone || "",
      }));
    }
  }, [authLoading, user, navigate]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [qrFile, setQrFile] = useState<File | null>(null);
  const [qrPreview, setQrPreview] = useState<string | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);
  const [helpContacts, setHelpContacts] = useState<HelpContact[]>([emptyHelpContact()]);

  const [form, setForm] = useState({
    name: "",
    season: "Season 2026",
    description: "",
    venue: "",
    location: "",
    auction_date: "",
    organizer_name: "",
    organizer_phone: "",
    currency: "INR",
    currency_symbol: "₹",
    registration_fee: "500",
    payment_phone: "",
    payment_upi_id: "",
    payment_instructions: "",
    team_purse: "1500000",
    squad_size: "15",
    min_squad_size: "11",
    max_squad_size: "18",
    star_base_price: "50000",
    gold_base_price: "25000",
    silver_base_price: "10000",
    min_bid_increment: "1000",
  });

  const setNum = (key: keyof typeof form, val: string) =>
    setForm({ ...form, [key]: val.replace(/[^\d]/g, "") });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!form.name.trim()) {
      setError("Tournament Name is mandatory.");
      return;
    }
    if (!form.star_base_price || !form.gold_base_price || !form.silver_base_price) {
      setError("Please enter Star, Gold, and Silver player base prices.");
      return;
    }
    if (!form.min_bid_increment || Number(form.min_bid_increment) <= 0) {
      setError("Bid Increment must be greater than 0.");
      return;
    }
    const helpError = validateHelpContacts(helpContacts);
    if (helpError) {
      setError(helpError);
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (v !== "") fd.append(k, v);
      });
      fd.append("default_base_price", form.silver_base_price);
      fd.append("help_contacts", JSON.stringify(cleanHelpContacts(helpContacts)));
      if (logoFile) fd.append("logo", logoFile);
      if (qrFile) fd.append("payment_qr_code", qrFile);
      if (bannerFile) fd.append("banner", await compressImage(bannerFile, 2000, 0.88));

      const res = await api.post("/tournaments/", fd);
      navigate(`/dashboard/tournaments/${res.data.id}`);
    } catch (err: any) {
      setError(extractErrorMessage(err, "Could not create tournament."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MainLayout>
      <div className="w-full max-w-[1400px] mx-auto px-3 sm:px-5 lg:px-6 py-6">
        <div className="surface-elevated rounded-2xl p-6 sm:p-8">
          <div className="flex items-center gap-3.5 pb-5 border-b border-slate-200">
            <div className="w-12 h-12 rounded-xl bg-blue-700 flex items-center justify-center ring-1 ring-amber-400/50">
              <Trophy className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Create New Tournament
              </h1>
              <p className="text-sm text-slate-600">
                Set tournament details, Star / Gold / Silver category base prices, bid increment,
                and purse rules.
              </p>
            </div>
          </div>

          {error && (
            <div className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="field-label">
                  Tournament Name <RequiredStar />
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. City Premier League 2026"
                  className="field-input"
                />
              </div>
              <div>
                <label className="field-label">Season</label>
                <input
                  value={form.season}
                  onChange={(e) => setForm({ ...form, season: e.target.value })}
                  className="field-input"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="field-label">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="field-input"
                />
              </div>
              <div>
                <label className="field-label">Venue / Ground</label>
                <input
                  value={form.venue}
                  onChange={(e) => setForm({ ...form, venue: e.target.value })}
                  className="field-input"
                />
              </div>
              <div>
                <label className="field-label">City / Location</label>
                <input
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  className="field-input"
                />
              </div>
              <div>
                <label className="field-label">Auction Date</label>
                <input
                  type="date"
                  value={form.auction_date}
                  onChange={(e) => setForm({ ...form, auction_date: e.target.value })}
                  className="field-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="field-label">Auction Tournament Creator / Organizer Name</label>
                <input
                  value={form.organizer_name}
                  onChange={(e) => setForm({ ...form, organizer_name: e.target.value })}
                  placeholder="Creator or organizer full name"
                  className="field-input"
                />
              </div>
              <div>
                <label className="field-label">Creator Phone Number</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={form.organizer_phone}
                  onChange={(e) =>
                    setForm({ ...form, organizer_phone: e.target.value.replace(/[^\d+ -]/g, "") })
                  }
                  placeholder="10-digit phone number"
                  className="field-input"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex items-center gap-3 p-4 rounded-xl surface-blue border-dashed cursor-pointer hover:border-blue-600 transition">
                {logoPreview ? (
                  <img
                    src={logoPreview}
                    alt="Tournament logo preview"
                    className="w-14 h-14 rounded-xl object-contain bg-white p-1 border border-blue-200 shrink-0"
                  />
                ) : (
                  <Upload className="w-5 h-5 text-blue-700 shrink-0" />
                )}
                <div className="text-sm min-w-0">
                  <div className="font-semibold text-slate-900">Tournament Logo (Icon)</div>
                  <div className="text-xs text-slate-600 truncate">
                    {logoFile ? logoFile.name : "Small square icon — separate from the banner below"}
                  </div>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setLogoFile(f);
                    if (f) {
                      const r = new FileReader();
                      r.onload = () => setLogoPreview(String(r.result || ""));
                      r.readAsDataURL(f);
                    } else {
                      setLogoPreview(null);
                    }
                  }}
                  className="hidden"
                />
              </label>

              <label className="flex items-center gap-3 p-4 rounded-xl surface-gold border-dashed cursor-pointer hover:border-amber-500 transition">
                {qrPreview ? (
                  <img
                    src={qrPreview}
                    alt="Payment QR preview"
                    className="w-14 h-14 rounded-xl object-contain bg-white p-1 border border-amber-300 shrink-0"
                  />
                ) : (
                  <Upload className="w-5 h-5 text-amber-700 shrink-0" />
                )}
                <div className="text-sm min-w-0">
                  <div className="font-semibold text-slate-900">Payment QR Code (PhonePe)</div>
                  <div className="text-xs text-amber-800 truncate">
                    {qrFile ? qrFile.name : "Upload PhonePe / UPI QR"}
                  </div>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setQrFile(f);
                    if (f) {
                      const r = new FileReader();
                      r.onload = () => setQrPreview(String(r.result || ""));
                      r.readAsDataURL(f);
                    } else {
                      setQrPreview(null);
                    }
                  }}
                  className="hidden"
                />
              </label>
            </div>

            {/* Tournament Banner (shown large on Player & Team Registration pages) */}
            <label className="block rounded-xl surface-blue border-dashed cursor-pointer hover:border-blue-600 transition overflow-hidden">
              {bannerPreview ? (
                <img
                  src={bannerPreview}
                  alt="Tournament banner preview"
                  className="w-full max-h-[420px] object-contain bg-white"
                />
              ) : (
                <div className="flex items-center gap-3 p-4">
                  <ImageIcon className="w-5 h-5 text-blue-700 shrink-0" />
                  <div className="text-sm">
                    <div className="font-semibold text-slate-900">Tournament Banner / Poster (Wide Image)</div>
                    <div className="text-xs text-slate-600">
                      Upload PNG or JPG. Shown on Player & Team Registration pages, the success
                      screen, and your dashboards.
                    </div>
                  </div>
                </div>
              )}
              {bannerPreview && (
                <div className="px-4 py-2 text-xs font-semibold text-blue-800 border-t border-blue-200 bg-white/70">
                  {bannerFile?.name} — click to change banner
                </div>
              )}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  setBannerFile(f);
                  if (f) {
                    const r = new FileReader();
                    r.onload = () => setBannerPreview(String(r.result || ""));
                    r.readAsDataURL(f);
                  } else {
                    setBannerPreview(null);
                  }
                }}
                className="hidden"
              />
            </label>

            {/* Help / Support Contact Numbers (at least one) */}
            <div className="p-5 rounded-xl surface-blue space-y-3">
              <div className="flex items-start gap-2.5">
                <LifeBuoy className="w-5 h-5 text-blue-700 mt-0.5 shrink-0" />
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Help Contact Numbers <RequiredStar />
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Players and teams will see these numbers on the registration pages if they need
                    help. Add at least one.
                  </p>
                </div>
              </div>
              <HelpContactsEditor value={helpContacts} onChange={setHelpContacts} />
            </div>

            {/* Player Category Base Prices (Star / Gold / Silver — Organizer Assigned Only) */}
            <div className="p-5 rounded-xl surface-blue space-y-4">
              <div className="flex items-start gap-2.5">
                <Star className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" />
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Player Category Base Prices (Star, Gold & Silver)
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Configure base prices for each tier. Only the tournament organizer assigns Star,
                    Gold, or Silver to players — players cannot choose their own category.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="field-label">
                    Star Player Base Price ({form.currency_symbol}) <RequiredStar />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    required
                    value={form.star_base_price}
                    onChange={(e) => setNum("star_base_price", e.target.value)}
                    placeholder="e.g. 50000"
                    className="field-input"
                  />
                </div>
                <div>
                  <label className="field-label">
                    Gold Player Base Price ({form.currency_symbol}) <RequiredStar />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    required
                    value={form.gold_base_price}
                    onChange={(e) => setNum("gold_base_price", e.target.value)}
                    placeholder="e.g. 25000"
                    className="field-input"
                  />
                </div>
                <div>
                  <label className="field-label">
                    Silver Player Base Price ({form.currency_symbol}) <RequiredStar />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    required
                    value={form.silver_base_price}
                    onChange={(e) => setNum("silver_base_price", e.target.value)}
                    placeholder="e.g. 10000"
                    className="field-input"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-blue-200">
                <div>
                  <label className="field-label">
                    Bid Increment ({form.currency_symbol}) <RequiredStar />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    required
                    value={form.min_bid_increment}
                    onChange={(e) => setNum("min_bid_increment", e.target.value)}
                    placeholder="e.g. 1000"
                    className="field-input"
                  />
                  <p className="text-[11px] text-slate-600 mt-1">
                    Amount added on each Up Arrow / bid increase.
                  </p>
                </div>
                <div>
                  <label className="field-label">
                    Team Purse ({form.currency_symbol}) <RequiredStar />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    required
                    value={form.team_purse}
                    onChange={(e) => setNum("team_purse", e.target.value)}
                    className="field-input"
                  />
                  <p className="text-[11px] text-slate-600 mt-1">
                    Total auction budget per franchise.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="field-label">
                  Player Registration Fee ({form.currency_symbol})
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={form.registration_fee}
                  onChange={(e) => setNum("registration_fee", e.target.value)}
                  className="field-input"
                />
              </div>
              <div>
                <label className="field-label">Payment Phone (GPay / PhonePe)</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={form.payment_phone}
                  onChange={(e) =>
                    setForm({ ...form, payment_phone: e.target.value.replace(/[^\d+ ]/g, "") })
                  }
                  className="field-input"
                />
              </div>
              <div>
                <label className="field-label">Payment UPI ID</label>
                <input
                  value={form.payment_upi_id}
                  onChange={(e) => setForm({ ...form, payment_upi_id: e.target.value })}
                  placeholder="e.g. yourname@ybl"
                  className="field-input"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="field-label">Payment Verification Instructions</label>
                <textarea
                  rows={2}
                  value={form.payment_instructions}
                  onChange={(e) => setForm({ ...form, payment_instructions: e.target.value })}
                  placeholder="e.g. Scan the PhonePe QR, pay the registration fee, then upload the payment screenshot."
                  className="field-input"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200">
              <h2 className="font-display text-lg font-bold text-slate-900 mb-3">
                Squad Size Rules
              </h2>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="field-label">
                    Min Squad Size <RequiredStar />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    required
                    value={form.min_squad_size}
                    onChange={(e) => setNum("min_squad_size", e.target.value)}
                    className="field-input"
                  />
                </div>
                <div>
                  <label className="field-label">
                    Target Squad Size <RequiredStar />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    required
                    value={form.squad_size}
                    onChange={(e) => setNum("squad_size", e.target.value)}
                    className="field-input"
                  />
                </div>
                <div>
                  <label className="field-label">
                    Max Squad Size <RequiredStar />
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    required
                    value={form.max_squad_size}
                    onChange={(e) => setNum("max_squad_size", e.target.value)}
                    className="field-input"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl btn-primary font-display font-bold text-base"
            >
              {submitting ? "Creating Tournament..." : "Create Tournament"}
            </button>
          </form>
        </div>
      </div>
    </MainLayout>
  );
};
