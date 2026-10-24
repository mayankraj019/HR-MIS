import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "org.baif.hrmis",
  appName: "HR MIS",
  webDir: "out",
  server: {
    androidScheme: "https",
    iosScheme: "https",
    cleartext: false,
  },
  plugins: {
    Camera: {
      presentationStyle: "fullscreen",
    },
    Geolocation: {
      // High accuracy GNSS capture for field staff attendance
    },
    CapacitorHttp: {
      enabled: true,
    },
  },
};

export default config;
