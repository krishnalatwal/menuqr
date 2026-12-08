// Fixed decorative QR-style mark (same motif as the sign-in brand panel).
const QR_CELLS = [
  1, 1, 1, 0, 1, 0, 1,
  1, 0, 1, 0, 0, 1, 1,
  1, 1, 1, 1, 0, 1, 0,
  0, 0, 1, 0, 1, 0, 1,
  1, 0, 1, 1, 1, 0, 0,
  0, 1, 0, 1, 0, 1, 1,
  1, 1, 0, 0, 1, 1, 1,
];

export function QrMark({ dark = false, className = "" }) {
  return (
    <div
      aria-hidden="true"
      className={`grid w-24 grid-cols-7 gap-[3px] ${className}`}
    >
      {QR_CELLS.map((filled, i) => (
        <span
          key={i}
          className={`aspect-square rounded-[2px] ${
            filled
              ? dark
                ? "bg-green-800"
                : "bg-white"
              : dark
                ? "bg-green-800/15"
                : "bg-white/15"
          }`}
        />
      ))}
    </div>
  );
}

export function Spinner() {
  return (
    <div className="flex items-center justify-center py-16">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-stone-300 border-t-green-700" />
    </div>
  );
}

export function ErrorBox({ message }) {
  if (!message) return null;
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {message}
    </div>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-stone-700">
        {label}
      </span>
      {children}
      {hint ? (
        <span className="mt-1 block text-xs text-stone-500">{hint}</span>
      ) : null}
    </label>
  );
}

export const inputClass =
  "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-green-700 focus:ring-2 focus:ring-green-700/20";

export function PrimaryButton({ children, className = "", ...props }) {
  return (
    <button
      className={`rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-50 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function GhostButton({ children, className = "", ...props }) {
  return (
    <button
      className={`rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function DangerButton({ children, className = "", ...props }) {
  return (
    <button
      className={`rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

/** The Indian veg / non-veg mark: a square outline with a filled circle
 *  (veg, green), a triangle (non-veg, brown) or a filled circle (egg, amber). */
export function VegMark({ veg, size = "md" }) {
  const box = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";
  const dot = size === "sm" ? "h-1.5 w-1.5" : "h-2 w-2";
  if (veg === "veg") {
    return (
      <span
        title="Veg"
        className={`inline-flex shrink-0 items-center justify-center rounded-[3px] border-2 border-green-700 bg-white ${box}`}
      >
        <span className={`rounded-full bg-green-700 ${dot}`} />
      </span>
    );
  }
  if (veg === "egg") {
    return (
      <span
        title="Egg"
        className={`inline-flex shrink-0 items-center justify-center rounded-[3px] border-2 border-amber-600 bg-white ${box}`}
      >
        <span className={`rounded-full bg-amber-600 ${dot}`} />
      </span>
    );
  }
  return (
    <span
      title="Non-veg"
      className={`inline-flex shrink-0 items-center justify-center rounded-[3px] border-2 border-red-900 bg-white ${box}`}
    >
      <span
        className="h-0 w-0 border-x-[4px] border-b-[7px] border-x-transparent border-b-red-900"
      />
    </span>
  );
}

/** Spice level: 0–3 small red dots. */
export function SpiceDots({ spice }) {
  if (!spice) return null;
  return (
    <span title={`Spice level ${spice}/3`} className="inline-flex gap-0.5">
      {[1, 2, 3].map((n) => (
        <span
          key={n}
          className={`h-1.5 w-1.5 rounded-full ${
            n <= spice ? "bg-red-600" : "bg-stone-200"
          }`}
        />
      ))}
    </span>
  );
}
