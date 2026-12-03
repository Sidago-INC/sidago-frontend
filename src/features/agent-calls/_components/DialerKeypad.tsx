import { TriangleAlert } from "lucide-react";

const KEYS: Array<{ key: string; letters: string; name: string }> = [
  { key: "1", letters: "", name: "1" },
  { key: "2", letters: "ABC", name: "2" },
  { key: "3", letters: "DEF", name: "3" },
  { key: "4", letters: "GHI", name: "4" },
  { key: "5", letters: "JKL", name: "5" },
  { key: "6", letters: "MNO", name: "6" },
  { key: "7", letters: "PQRS", name: "7" },
  { key: "8", letters: "TUV", name: "8" },
  { key: "9", letters: "WXYZ", name: "9" },
  { key: "*", letters: "", name: "star" },
  { key: "0", letters: "+", name: "0" },
  { key: "#", letters: "", name: "pound" },
];

/**
 * The in-call keypad: 3 x 4 keys for getting through a phone menu ("press 1
 * for sales"), with a line showing the digits pressed on this call.
 *
 * Click-only on purpose. There are no keyboard shortcuts for the digits,
 * because agents type notes during calls; the keys are ordinary buttons, so
 * Tab and Enter still reach them.
 */
export function DialerKeypad({
  digits,
  error,
  onPress,
}: {
  /** Everything pressed on this call, oldest first. */
  digits: string;
  /** The backend's plain message when a send was refused. */
  error: string | null;
  onPress: (key: string) => void;
}) {
  return (
    <div
      id="dialer-keypad"
      role="group"
      aria-label="Keypad"
      data-testid="dialer-keypad"
      className="w-full max-w-[17rem] rounded-xl border border-blue-200 bg-white p-3 shadow-sm dark:border-blue-900 dark:bg-gray-900"
    >
      <div
        data-testid="dialer-keypad-digits"
        // A status region, so a screen reader announces the label ("Digits
        // pressed: 1 2 3") and not the digits as one number.
        role="status"
        aria-live="polite"
        aria-label={digits ? `Digits pressed: ${digits.split("").join(" ")}` : "No digits pressed yet"}
        title={digits}
        className="mb-2 flex h-10 items-center justify-end overflow-hidden rounded-lg bg-slate-100 px-3 dark:bg-gray-800"
      >
        {digits ? (
          // Right-aligned and clipped on the left, so the newest digits stay in view.
          <span className="whitespace-nowrap font-mono text-lg font-semibold tracking-widest tabular-nums text-slate-900 dark:text-gray-100">
            {digits}
          </span>
        ) : (
          <span className="w-full text-center text-xs text-slate-500 dark:text-gray-400">Digits you press show here</span>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {KEYS.map((k) => (
          <button
            key={k.key}
            type="button"
            onClick={() => onPress(k.key)}
            aria-label={`Press ${k.name}`}
            data-testid={`dialer-key-${k.name}`}
            className="dialer-focus flex h-12 cursor-pointer flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-900 transition-colors hover:bg-slate-100 active:bg-blue-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700 dark:active:bg-blue-900/50"
          >
            <span className="text-lg font-semibold leading-none">{k.key}</span>
            {k.letters && <span className="mt-0.5 text-[9px] font-medium leading-none tracking-wider text-slate-500 dark:text-gray-400">{k.letters}</span>}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" data-testid="dialer-keypad-error" className="mt-2 flex items-start gap-1.5 rounded-lg bg-red-50 px-2.5 py-2 text-xs font-medium text-red-800 dark:bg-red-950/40 dark:text-red-200">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
