import React from "react";
import { Phone, Plus, Trash2, LifeBuoy } from "lucide-react";
import { HelpContact, Tournament } from "../../types";
import { resolveMediaUrl } from "../../services/api";

/** Full-width tournament banner/poster. Renders nothing when no banner was uploaded. */
export const TournamentBanner: React.FC<{
  tournament: Pick<Tournament, "banner" | "name">;
  className?: string;
  maxHeightClass?: string;
}> = ({ tournament, className = "", maxHeightClass = "max-h-[80vh]" }) => {
  const src = resolveMediaUrl(tournament.banner);
  if (!src) return null;
  return (
    <div className={`overflow-hidden bg-slate-900/5 ${className}`}>
      <img
        src={src}
        alt={`${tournament.name} banner`}
        className={`w-full h-auto ${maxHeightClass} object-contain mx-auto`}
        decoding="async"
      />
    </div>
  );
};

/** Public "Need help?" box listing the organizer's helpline numbers as tap-to-call links. */
export const HelpContactsBox: React.FC<{ contacts?: HelpContact[]; className?: string }> = ({
  contacts,
  className = "",
}) => {
  const list = (contacts || []).filter((c) => c && c.phone);
  if (list.length === 0) return null;
  return (
    <div className={`p-4 rounded-xl bg-blue-50/70 border border-blue-200 ${className}`}>
      <div className="flex items-center gap-2 text-sm font-bold text-[#0f2147]">
        <LifeBuoy className="w-4 h-4 text-blue-700" /> Need help? Contact the organizers
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {list.map((c, i) => (
          <a
            key={`${c.phone}-${i}`}
            href={`tel:${c.phone}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-blue-200 hover:border-blue-500 text-sm transition"
          >
            <Phone className="w-3.5 h-3.5 text-blue-700" />
            {c.name && <span className="font-semibold text-slate-800">{c.name}:</span>}
            <span className="font-mono font-bold text-blue-800">{c.phone}</span>
          </a>
        ))}
      </div>
    </div>
  );
};

export const emptyHelpContact = (): HelpContact => ({ name: "", phone: "" });

/** Returns an error message, or "" when at least one valid contact is present and all rows are valid. */
export const validateHelpContacts = (contacts: HelpContact[]): string => {
  const filled = contacts.filter((c) => c.name.trim() || c.phone.trim());
  if (filled.length === 0) return "Add at least one help contact phone number.";
  for (let i = 0; i < filled.length; i++) {
    if (!/^\d{10}$/.test(filled[i].phone.replace(/\D/g, ""))) {
      return `Help contact #${i + 1}: phone number must be exactly 10 digits.`;
    }
  }
  return "";
};

export const cleanHelpContacts = (contacts: HelpContact[]): HelpContact[] =>
  contacts
    .map((c) => ({ name: c.name.trim(), phone: c.phone.replace(/\D/g, "") }))
    .filter((c) => c.name || c.phone);

/** Organizer editor: one or more help numbers with "Add another number". */
export const HelpContactsEditor: React.FC<{
  value: HelpContact[];
  onChange: (next: HelpContact[]) => void;
}> = ({ value, onChange }) => {
  const rows = value.length > 0 ? value : [emptyHelpContact()];
  const update = (idx: number, patch: Partial<HelpContact>) =>
    onChange(rows.map((r, i) => (i === idx ? { ...r, ...patch } : r)));

  return (
    <div className="space-y-2.5">
      {rows.map((row, idx) => (
        <div key={idx} className="flex flex-col sm:flex-row gap-2 sm:items-center">
          <input
            value={row.name}
            onChange={(e) => update(idx, { name: e.target.value })}
            placeholder="Contact name (optional)"
            className="field-input sm:flex-1"
          />
          <div className="flex gap-2 sm:flex-1">
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={row.phone}
              onChange={(e) => update(idx, { phone: e.target.value.replace(/\D/g, "").slice(0, 10) })}
              placeholder="10-digit phone number"
              className="field-input flex-1"
            />
            {rows.length > 1 && (
              <button
                type="button"
                onClick={() => onChange(rows.filter((_, i) => i !== idx))}
                title="Remove this number"
                className="px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      ))}
      {rows.length < 10 && (
        <button
          type="button"
          onClick={() => onChange([...rows, emptyHelpContact()])}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg surface-blue hover:bg-blue-100 text-xs font-bold text-blue-800"
        >
          <Plus className="w-3.5 h-3.5" /> Add another number
        </button>
      )}
    </div>
  );
};
