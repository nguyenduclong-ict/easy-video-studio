import type { ElementTransition } from "../types";

export interface EffectPreset {
  id: string;
  kind: "effect";
  effectType: string;
  name: string;
}

export interface TransitionPreset {
  id: string;
  kind: "transition";
  name: string;
  transition: ElementTransition;
}

export const EFFECT_PRESETS: EffectPreset[] = [
  { id: "fx-none", kind: "effect", effectType: "none", name: "None" },
  {
    id: "fx-blackwhite",
    kind: "effect",
    effectType: "blackwhite",
    name: "B&W",
  },
  { id: "fx-invert", kind: "effect", effectType: "invert", name: "Invert" },
  {
    id: "fx-mirror-x",
    kind: "effect",
    effectType: "mirror_x",
    name: "Mirror X",
  },
  {
    id: "fx-mirror-y",
    kind: "effect",
    effectType: "mirror_y",
    name: "Mirror Y",
  },
  { id: "fx-gamma", kind: "effect", effectType: "gamma", name: "Gamma" },
  {
    id: "fx-painting",
    kind: "effect",
    effectType: "painting",
    name: "Painting",
  },
  { id: "fx-noise", kind: "effect", effectType: "noise", name: "Noise" },
  { id: "fx-shake", kind: "effect", effectType: "shake", name: "Shake" },
  { id: "fx-float", kind: "effect", effectType: "float", name: "Float" },
];

export const TRANSITION_PRESETS: TransitionPreset[] = [
  {
    id: "transition-fade",
    kind: "transition",
    name: "Fade",
    transition: { type: "fade", duration: 1 },
  },
  {
    id: "transition-crossfade",
    kind: "transition",
    name: "Cross Fade",
    transition: { type: "crossfade", duration: 1 },
  },
  {
    id: "transition-flash",
    kind: "transition",
    name: "Flash",
    transition: { type: "flash", duration: 0.6 },
  },
];
