/**
 * Isomorphic Platform Bridge for BAIF HR MIS
 * Provides unified access to native device hardware (GPS, Camera, Network, Storage)
 * across both Capacitor Native Containers (iOS/Android) and Evergreen Web Browsers.
 *
 * Adheres to Architectural Rule: Zero duplication of business logic between web and mobile.
 */

import { Capacitor } from "@capacitor/core";
import { Geolocation, Position } from "@capacitor/geolocation";
import { Camera, CameraResultType, CameraSource, Photo } from "@capacitor/camera";
import { Network, ConnectionStatus } from "@capacitor/network";
import { App } from "@capacitor/app";

export interface GeoCoordinates {
  latitude: number;
  longitude: number;
  accuracy: number;
  isMock: boolean;
  timestamp: number;
}

export interface CapturedPhoto {
  uri: string;
  format: string;
  webPath?: string;
}

export class PlatformBridge {
  /**
   * Returns true if executing inside a native Capacitor container (iOS or Android).
   */
  static isNative(): boolean {
    return Capacitor.isNativePlatform();
  }

  /**
   * Returns active platform: 'ios' | 'android' | 'web'
   */
  static getPlatform(): "ios" | "android" | "web" {
    return Capacitor.getPlatform() as "ios" | "android" | "web";
  }

  /**
   * Captures high-accuracy GPS coordinates for attendance and field visits.
   * Uses Capacitor Geolocation on mobile; falls back to browser Geolocation API on web.
   */
  static async getCurrentLocation(): Promise<GeoCoordinates> {
    if (this.isNative()) {
      // Check and request native permission
      const perm = await Geolocation.checkPermissions();
      if (perm.location !== "granted") {
        const req = await Geolocation.requestPermissions();
        if (req.location !== "granted") {
          throw new Error("Location permission denied. GPS coordinates are required for verification.");
        }
      }

      const pos: Position = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      });

      return {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        isMock: false,
        timestamp: pos.timestamp,
      };
    }

    // Web Fallback (HTML5 Geolocation)
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Geolocation is not supported by your browser."));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            isMock: false,
            timestamp: pos.timestamp,
          });
        },
        (err) => {
          reject(new Error(`Failed to capture location: ${err.message}`));
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    });
  }

  /**
   * Captures photo evidence for field visits, daily activities, and profile photos.
   * Uses native camera hardware on mobile; falls back to HTML input stream on web.
   */
  static async capturePhoto(source: CameraSource = CameraSource.Camera): Promise<CapturedPhoto> {
    if (this.isNative()) {
      const perm = await Camera.checkPermissions();
      if (perm.camera !== "granted") {
        const req = await Camera.requestPermissions();
        if (req.camera !== "granted") {
          throw new Error("Camera permission denied. Camera access is required to take photo evidence.");
        }
      }

      const photo: Photo = await Camera.getPhoto({
        quality: 75,
        width: 1280,
        height: 720,
        allowEditing: false,
        resultType: CameraResultType.Uri,
        source,
      });

      return {
        uri: photo.path || photo.webPath || "",
        format: photo.format,
        webPath: photo.webPath,
      };
    }

    // Web Fallback: dynamic file input trigger
    return new Promise((resolve, reject) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      if (source === CameraSource.Camera) {
        input.capture = "environment";
      }

      input.onchange = () => {
        const file = input.files?.[0];
        if (file) {
          const url = URL.createObjectURL(file);
          resolve({
            uri: url,
            format: file.type.split("/")[1] || "jpeg",
            webPath: url,
          });
        } else {
          reject(new Error("Photo capture cancelled."));
        }
      };

      input.oncancel = () => {
        reject(new Error("Photo capture cancelled."));
      };

      input.click();
    });
  }

  /**
   * Returns current network connection status (online / offline).
   */
  static async getNetworkStatus(): Promise<ConnectionStatus> {
    if (this.isNative()) {
      return await Network.getStatus();
    }

    return {
      connected: navigator.onLine,
      connectionType: navigator.onLine ? "wifi" : "none",
    };
  }

  /**
   * Subscribes to network status changes (online/offline transitions).
   */
  static addNetworkListener(callback: (status: ConnectionStatus) => void): () => void {
    if (this.isNative()) {
      const handlePromise = Network.addListener("networkStatusChange", callback);
      return () => {
        handlePromise.then((h) => h.remove());
      };
    }

    const onlineHandler = () => callback({ connected: true, connectionType: "wifi" });
    const offlineHandler = () => callback({ connected: false, connectionType: "none" });

    window.addEventListener("online", onlineHandler);
    window.addEventListener("offline", offlineHandler);

    return () => {
      window.removeEventListener("online", onlineHandler);
      window.removeEventListener("offline", offlineHandler);
    };
  }

  /**
   * Subscribes to app state changes (foreground / background resume).
   */
  static addAppStateListener(callback: (isActive: boolean) => void): () => void {
    if (this.isNative()) {
      const handlePromise = App.addListener("appStateChange", (state) => {
        callback(state.isActive);
      });
      return () => {
        handlePromise.then((h) => h.remove());
      };
    }

    const visibilityHandler = () => {
      callback(!document.hidden);
    };

    document.addEventListener("visibilitychange", visibilityHandler);
    return () => {
      document.removeEventListener("visibilitychange", visibilityHandler);
    };
  }
}
