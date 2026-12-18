import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.litplanner.lit',
  appName: 'Lit: Calm Daily Planner',
  webDir: 'dist-native',
  // Light-theme cream — matches src/theme.js's `bg` for the light theme, so
  // the WebView's own background never flashes white before the app's CSS
  // (or the rare moment something scrolls past the edge) paints over it.
  backgroundColor: '#F6F1EA',
  ios: {
    // The web content draws under the status bar/notch itself (paired with
    // the app's own safe-area padding in TopBar/Dock) instead of WKWebView
    // auto-inserting its own inset, which would double up with ours.
    contentInset: 'never',
    backgroundColor: '#F6F1EA',
  },
  plugins: {
    Keyboard: {
      resize: 'native',
      resizeOnFullScreen: true,
    },
  },
};

export default config;
