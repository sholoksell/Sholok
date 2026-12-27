import wordmark from "@/assets/brand/sholok-logo.png";
import icon from "@/assets/brand/sholok-icon.png";
import { cn } from "@/lib/utils";

/** Official SHOLOK wordmark. Set only a height; width follows the image's own ratio. */
export const BrandLogo = ({ className }: { className?: string }) => (
  <img
    src={wordmark}
    alt="SHOLOK"
    width={2400}
    height={645}
    draggable={false}
    className={cn("inline-block h-8 w-auto object-contain select-none", className)}
  />
);

/** Official SHOLOK "S" icon, for compact brand marks. Pass alt when it stands alone. */
export const BrandIcon = ({ className, alt = "" }: { className?: string; alt?: string }) => (
  <img
    src={icon}
    alt={alt}
    width={256}
    height={256}
    draggable={false}
    className={cn("w-8 h-8 flex-shrink-0 select-none", className)}
  />
);
