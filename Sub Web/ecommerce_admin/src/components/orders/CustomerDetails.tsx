import { customerDetailsLines, type AddressLike } from '@/lib/customerDetails';

interface Props {
  address: AddressLike | null | undefined;
  fallbackName?: string;
  title?: boolean;
  className?: string;
  textClassName?: string;
}

// Renders the standard Customer Details block (see lib/customerDetails.ts).
export function CustomerDetailsBlock({ address, fallbackName = '', title = false, className = '', textClassName = 'text-xs text-muted-foreground' }: Props) {
  const lines = customerDetailsLines(address, fallbackName);
  return (
    <div className={className} data-testid="customer-details">
      {title && <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">Customer Details</p>}
      {lines.map((l, i) => (
        <p key={l.key} data-field={l.key} className={i === 0 ? 'font-semibold text-sm text-foreground' : textClassName}>{l.text}</p>
      ))}
    </div>
  );
}

// Optional section: renders nothing when there are no instructions. Preserves line breaks; React escapes the text.
export function DeliveryInstructionsBlock({ text, className = '' }: { text?: string | null; className?: string }) {
  const t = (text ?? '').toString().trim();
  if (!t) return null;
  return (
    <div className={className} data-testid="delivery-instructions">
      <p className="font-semibold text-sm mb-1">Delivery Instructions</p>
      <p className="text-xs text-muted-foreground whitespace-pre-line break-words">{t}</p>
    </div>
  );
}
