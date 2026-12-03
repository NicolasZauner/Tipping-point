// The guided tour and presenter mode. The tour walks fixed steps; each step sets the screen and
// the state it needs. Presenter mode is larger type and fewer controls for showing the app on a
// projector; it's a class on <html> so plain CSS can do it.
import { create } from "zustand";

type TourState = {
  step: number | null;
  presenter: boolean;
  start: () => void;
  go: (step: number) => void;
  stop: () => void;
  setPresenter: (on: boolean) => void;
};

export const useTour = create<TourState>((set) => ({
  step: null,
  presenter: false,
  start: () => set({ step: 0 }),
  go: (step) => set({ step }),
  stop: () => set({ step: null }),
  setPresenter: (presenter) => {
    document.documentElement.toggleAttribute("data-presenter", presenter);
    set({ presenter });
  },
}));
