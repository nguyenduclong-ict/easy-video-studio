import { create } from "zustand";

interface PlaybackStoreState {
  currentTime: number;
  isPlaying: boolean;
  isPreviewMuted: boolean;
  resetPlayback: (() => void) | null;
  setCurrentTime: ((time: number) => void) | null;
  setIsPlaying: ((value: boolean) => void) | null;
  syncPlayback: (state: Partial<PlaybackStoreState>) => void;
  togglePreviewFullscreen: (() => Promise<void>) | null;
  togglePreviewMute: (() => void) | null;
}

export const usePlaybackStore = create<PlaybackStoreState>((set) => ({
  currentTime: 0,
  isPlaying: false,
  isPreviewMuted: false,
  resetPlayback: null,
  setCurrentTime: null,
  setIsPlaying: null,
  syncPlayback: (state) => set(state),
  togglePreviewFullscreen: null,
  togglePreviewMute: null,
}));
