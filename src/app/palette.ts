/**
 * Button gradients. Every stop gives white text at least 4.5:1 contrast
 * (checked in palette.test.ts), so no label ever sits on a pale patch.
 */
export const GRADIENTS = {
  blue: { from: "#0162c8", to: "#087ea6" },
  violet: { from: "#7a58e0", to: "#b8399a" },
  red: { from: "#c9423d", to: "#a82f3c" },
} as const;

export type GradientName = keyof typeof GRADIENTS;
