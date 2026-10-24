/**
 * Global Application Configuration and Metadata
 * Central registry for project identity, timeouts, pagination, and feature flags.
 */

export const APP_CONFIG = {
  name: "HR MIS",
  fullName: "Human Resources Management Information System",
  projectCode: "SSP 2.0",
  projectTitle: "Swayamshree Project",
  organization: "BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation",
  version: "1.0.0",

  // Network and API timeouts (milliseconds)
  timeouts: {
    request: 15000,
    syncPush: 30000,
    locationCapture: 15000,
  },

  // Field entry limits
  limits: {
    maxDailyActivityHours: 24,
    maxTourDurationDays: 30,
    maxPhotoUploadSizeBytes: 10 * 1024 * 1024, // 10MB
    defaultPageSize: 20,
    maxOfflineOutboxItems: 500,
  },

  // Feature Flags
  features: {
    enableBiometrics: true,
    enableOfflineSync: true,
    enableMockLocationDetection: true,
    enableSelfAssessment: true,
  },
} as const;

export type AppConfig = typeof APP_CONFIG;
