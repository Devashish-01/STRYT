declare module "react-native" {
  export type AppStateStatus = "active" | "background" | "inactive" | "unknown" | "extension";
  export const AppState: {
    addEventListener: (event: string, listener: (state: AppStateStatus) => void) => { remove: () => void };
  };
  export const Platform: { OS: string };
  export const Linking: any;
}
