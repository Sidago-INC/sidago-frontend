import { TypeBadge } from "@/components/ui";

// "!" is needed because TypeBadge appends className after its own tone classes,
// and Tailwind resolves conflicts by stylesheet order, not class order.
const BLACKLISTED_CLASS =
  "border-red-300! bg-red-100! text-red-700! dark:border-red-800! dark:bg-red-950/40! dark:text-red-300!";

/** Lead type badge, red when this brand is one of the lead's blacklisted brands. */
export function BlocklistLeadTypeBadge({
  value,
  brand,
  blacklistedBrands,
}: {
  value: string | null | undefined;
  brand: string;
  blacklistedBrands: string[];
}) {
  return (
    <TypeBadge
      value={value}
      kind="lead"
      className={
        blacklistedBrands.includes(brand) ? BLACKLISTED_CLASS : undefined
      }
    />
  );
}
