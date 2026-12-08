import React from 'react';

interface MachineIconProps {
  className?: string;
  size?: number;
}

export function MachineIcon({ className = 'h-4 w-4', size }: MachineIconProps) {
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
      {/* Smart vending machine cabinet */}
      <rect x="4" y="2" width="16" height="20" rx="2" />
      {/* Glass display window */}
      <rect x="7" y="5" width="7" height="9" rx="1" />
      {/* Spiral product slots inside display */}
      <line x1="9" y1="8" x2="12" y2="8" />
      <line x1="9" y1="11" x2="12" y2="11" />
      {/* Side payment / keypad strip */}
      <line x1="16.5" y1="6" x2="17.5" y2="6" />
      <line x1="16.5" y1="9" x2="17.5" y2="9" />
      <line x1="16.5" y1="12" x2="17.5" y2="12" />
      {/* Dispense pickup tray */}
      <rect x="7" y="16.5" width="10" height="2.5" rx="0.75" />
    </svg>
  );
}
