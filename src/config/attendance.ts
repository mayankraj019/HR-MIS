/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Attendance, Geofencing & Operational Configuration
 *
 * Formalizes:
 * - GPS accuracy thresholds and timeouts
 * - Registered BAIF Gujarat office geofence locations
 * - Haversine spherical distance calculations
 * - Shift timings, grace periods, and punctuality rules (DEC-01, DEC-02, DEC-03)
 * - Permitted hardware exceptions
 */

export interface OfficeGeofenceLocation {
  id: string;
  name: string;
  code: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  address: string;
}

export const ATTENDANCE_CONFIG = {
  // --------------------------------------------------------------------------
  // 1. GNSS / GPS Telemetry Constraints
  // --------------------------------------------------------------------------
  /** Maximum acceptable accuracy radius in meters before a fix is rejected or flagged as inaccurate */
  MAX_ACCEPTABLE_ACCURACY_METERS: 100,

  /** Desired high accuracy threshold in meters for green verification badge */
  HIGH_ACCURACY_THRESHOLD_METERS: 30,

  /** Moderate accuracy threshold in meters */
  ACCEPTABLE_ACCURACY_THRESHOLD_METERS: 75,

  /** Timeout in milliseconds for device hardware location acquisition */
  GPS_TIMEOUT_MS: 15000,

  /** Default geofence radius in meters around office center (DEC-03) */
  DEFAULT_GEOFENCE_RADIUS_METERS: 100,

  // --------------------------------------------------------------------------
  // 2. Working Hours & Punctuality Policy (DEC-01, DEC-02)
  // --------------------------------------------------------------------------
  /** Standard official work day check-in start time */
  STANDARD_START_TIME: "09:30",

  /** Permitted grace period in minutes (DEC-01: 15 minutes -> 09:45 AM) */
  GRACE_PERIOD_MINUTES: 15,

  /** After this time, a morning punch is classified as HALF_DAY */
  HALF_DAY_CHECKIN_CUTOFF: "13:30",

  /** Minimum net working hours for full day attendance credit */
  FULL_DAY_MIN_HOURS: 7.5,

  /** Minimum net working hours for half day attendance credit */
  HALF_DAY_MIN_HOURS: 4.0,

  // --------------------------------------------------------------------------
  // 3. Offline & Clock Skew Boundaries
  // --------------------------------------------------------------------------
  /** Maximum allowed future clock skew before punch is rejected (10 minutes) */
  MAX_FUTURE_CLOCK_SKEW_MS: 10 * 60 * 1000,

  /** Maximum allowed historical punch age for direct offline sync (7 days) */
  MAX_OFFLINE_PUNCH_AGE_MS: 7 * 24 * 60 * 60 * 1000,

  // --------------------------------------------------------------------------
  // 4. Permitted Hardware Exceptions
  // --------------------------------------------------------------------------
  PERMITTED_EXCEPTIONS: [
    "HARDWARE_UNAVAILABLE",
    "PERMISSION_DENIED_DESKTOP",
    "INDOOR_SIGNAL_LOSS",
    "BROWSER_UNSUPPORTED",
    "EMERGENCY_FIELD_MOVEMENT",
  ] as const,
};

/**
 * Registered BAIF Gujarat Office Geofences
 * Used for verifying office-based attendance punches across Gujarat districts and blocks.
 */
export const REGISTERED_OFFICES: OfficeGeofenceLocation[] = [
  {
    id: "office-ahmedabad-state",
    name: "Ahmedabad State Office",
    code: "BAIF-HQ-AHM",
    latitude: 23.022505,
    longitude: 72.571365,
    radiusMeters: 100,
    address: "BAIF Development Research Foundation, State Office, Ahmedabad, Gujarat",
  },
  {
    id: "office-dahod-district",
    name: "Dahod District Project Office",
    code: "BAIF-DIS-DAH",
    latitude: 22.83984,
    longitude: 74.25439,
    radiusMeters: 120,
    address: "Swayamshree Project Office, Govindnagar, Dahod, Gujarat",
  },
  {
    id: "office-jhalod-block",
    name: "Jhalod Block Field Office",
    code: "BAIF-BLK-JHA",
    latitude: 22.95551,
    longitude: 74.15342,
    radiusMeters: 100,
    address: "BAIF Cluster Office, Near Bus Stand, Jhalod, Dahod District",
  },
  {
    id: "office-surat-regional",
    name: "Surat Regional Field Office",
    code: "BAIF-REG-SUR",
    latitude: 21.17024,
    longitude: 72.83106,
    radiusMeters: 100,
    address: "BAIF Livelihoods Center, Majura Gate, Surat, Gujarat",
  },
  {
    id: "office-godhra-panchmahal",
    name: "Godhra District Field Office",
    code: "BAIF-DIS-GOD",
    latitude: 22.77699,
    longitude: 73.61494,
    radiusMeters: 100,
    address: "BAIF Field Operations, Civil Lines, Godhra, Panchmahal, Gujarat",
  },
];

/**
 * Calculates geodesic distance between two latitude/longitude pairs using Haversine formula.
 * @returns Distance in whole meters.
 */
export function calculateHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3; // Earth radius in meters
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

export interface GeofenceEvaluationResult {
  isWithinGeofence: boolean;
  distanceMeters: number;
  nearestOffice: OfficeGeofenceLocation;
  officeName: string;
}

/**
 * Evaluates whether a captured GPS coordinate falls within any registered office geofence.
 */
export function evaluateOfficeGeofence(
  latitude: number,
  longitude: number,
  preferredOfficeCode?: string
): GeofenceEvaluationResult {
  let minDistance = Infinity;
  let closestOffice = REGISTERED_OFFICES[0];

  // If employee has a preferred/assigned office, check it first
  if (preferredOfficeCode) {
    const matched = REGISTERED_OFFICES.find((o) => o.code === preferredOfficeCode);
    if (matched) {
      const dist = calculateHaversineDistanceMeters(
        latitude,
        longitude,
        matched.latitude,
        matched.longitude
      );
      return {
        isWithinGeofence: dist <= matched.radiusMeters,
        distanceMeters: dist,
        nearestOffice: matched,
        officeName: matched.name,
      };
    }
  }

  for (const office of REGISTERED_OFFICES) {
    const dist = calculateHaversineDistanceMeters(
      latitude,
      longitude,
      office.latitude,
      office.longitude
    );
    if (dist < minDistance) {
      minDistance = dist;
      closestOffice = office;
    }
  }

  return {
    isWithinGeofence: minDistance <= closestOffice.radiusMeters,
    distanceMeters: minDistance,
    nearestOffice: closestOffice,
    officeName: closestOffice.name,
  };
}

/**
 * Determines attendance punctuality status based on check-in local time.
 * - Standard start: 09:30 AM
 * - Grace period up to: 09:45 AM -> PRESENT
 * - 09:46 AM to 01:30 PM -> LATE
 * - After 01:30 PM -> HALF_DAY
 */
export function determinePunctualityStatus(
  checkInDate: Date
): "PRESENT" | "LATE" | "HALF_DAY" {
  const hours = checkInDate.getHours();
  const minutes = checkInDate.getMinutes();
  const totalMinutes = hours * 60 + minutes;

  // 09:30 = 570 mins, +15 mins grace = 585 mins (09:45)
  const graceCutoff = 9 * 60 + 30 + ATTENDANCE_CONFIG.GRACE_PERIOD_MINUTES; // 585
  // 13:30 = 810 mins
  const halfDayCutoff = 13 * 60 + 30; // 810

  if (totalMinutes <= graceCutoff) {
    return "PRESENT";
  } else if (totalMinutes <= halfDayCutoff) {
    return "LATE";
  } else {
    return "HALF_DAY";
  }
}
