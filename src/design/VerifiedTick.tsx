// Verified tick shown next to a member's name once their KYC (Aadhaar via DigiLocker) is done.
// A scalloped seal with a check; the colour follows `className` (currentColor), the check is cut out in white.
import { cx } from "./ui";

export function VerifiedTick({ size = 20, className, title = "Identity verified" }: { size?: number; className?: string; title?: string }) {
  return (
    <span className={cx("inline-flex shrink-0 align-middle", /(^|\s)text-/.test(className ?? "") ? null : "text-text-accent", className)} title={title} data-verified-tick>
      <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={title}>
        <path fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" d="M12.00 1.00 L14.43 2.92 L17.50 2.47 L18.65 5.35 L21.53 6.50 L21.08 9.57 L23.00 12.00 L21.08 14.43 L21.53 17.50 L18.65 18.65 L17.50 21.53 L14.43 21.08 L12.00 23.00 L9.57 21.08 L6.50 21.53 L5.35 18.65 L2.47 17.50 L2.92 14.43 L1.00 12.00 L2.92 9.57 L2.47 6.50 L5.35 5.35 L6.50 2.47 L9.57 2.92Z" />
        <path fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" d="M7.6 12.2l3 3 5.8-6" />
      </svg>
    </span>
  );
}
