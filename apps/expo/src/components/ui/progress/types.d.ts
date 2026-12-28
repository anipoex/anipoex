export {};

declare module "panelui-native/components/progress" {
  interface ProgressProps {
    /**
     * M3's wavy bar, for work under way; `false` draws the flat one, for a share.
     * @platform android
     */
    wavy?: boolean;
  }
}
