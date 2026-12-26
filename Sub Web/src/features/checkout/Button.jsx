import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

// Same variants as the reference Button (components/ui/button.tsx); only checkout/control are used by the checkout.
export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: { checkout: 'checkout-button', control: 'checkout-control' },
      size: { default: 'h-9 px-4 py-2', icon: 'h-9 w-9' },
    },
    defaultVariants: { variant: 'control', size: 'default' },
  },
);

export const Button = React.forwardRef(({ className, variant, size, ...props }, ref) => (
  <button className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
));
Button.displayName = 'Button';
