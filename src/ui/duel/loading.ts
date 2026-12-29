/** The loading screen. It lies over the page while the 3D fight is put together behind it. */
export interface Loading {
  /** Move the bar to this share (0 to 1) and say what is happening. */
  step: (share: number, doing: string) => void;
  /** The fight doesn't begin before this, however quickly it has loaded. */
  seen: Promise<void>;
  close: () => void;
}
