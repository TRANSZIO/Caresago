import React from 'react';

interface SpiralIconProps {
  className?: string;
  size?: number;
}

export function SpiralIcon({ className = 'h-4 w-4', size }: SpiralIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={size ? { width: size, height: size } : undefined}
    >
      {/* Vending machine spiral coil design */}
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10c2.5 0 4.8-.9 6.5-2.5" />
      <path d="M12 5c-3.87 0-7 3.13-7 7s3.13 7 7 7c1.8 0 3.4-.7 4.6-1.8" />
      <path d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4c1 0 1.9-.4 2.5-1" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
    </svg>
  );
}
