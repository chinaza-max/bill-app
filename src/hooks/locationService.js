import { useState, useEffect, useCallback, useRef } from "react";
import { useSelector } from "react-redux";
import useRequest from "@/hooks/useRequest";

// ----------------------------------------------------
// HAVERSINE DISTANCE (meters)
// ----------------------------------------------------
function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371e3;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;

  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ====================================================
// MAIN HOOK
// ====================================================
export const useLocationService = (accessToken) => {
  const [isLocationEnabled, setIsLocationEnabled] = useState(false);
  const [locationPermission, setLocationPermission] = useState("prompt");
  const [showLocationNotification, setShowLocationNotification] =
    useState(false);

  const [lastLocationUpdate, setLastLocationUpdate] = useState(null);
  const [locationError, setLocationError] = useState(null);
  const [currentAccuracy, setCurrentAccuracy] = useState(null);

  const [locationStatus, setLocationStatus] = useState("idle");

  const { request } = useRequest();
  const reduxAccessToken = useSelector((s) => s.user.accessToken);
  accessToken = accessToken || reduxAccessToken;

  const lastSentRef = useRef(null); // { lat, lng, accuracy, time }
  const watchIdRef = useRef(null);
  const intervalRef = useRef(null);
  const retryIntervalRef = useRef(null);
  const inFlightRef = useRef(false);

  // ----------------------------------------------------
  // SEND LOCATION TO SERVER (deduplicated)
  // ----------------------------------------------------
  const sendLocationToServer = useCallback(
    async (lat, lng, accuracy, force = false) => {
      if (!accessToken || lat == null || lng == null) return false;

      const now = Date.now();
      const prev = lastSentRef.current;

      // Skip if position barely changed (< 5m) and we already sent within 20s,
      // unless forced or new reading is significantly more accurate.
      if (!force && prev) {
        const movedMeters = haversine(prev.lat, prev.lng, lat, lng);
        const ageMs = now - prev.time;
        const muchMoreAccurate = accuracy != null && prev.accuracy != null && accuracy < prev.accuracy * 0.6;
        if (movedMeters < 5 && ageMs < 20000 && !muchMoreAccurate) {
          return true;
        }
      }

      if (inFlightRef.current) return true;
      inFlightRef.current = true;

      try {
        setLocationStatus("pending");

        const res = await request("/api/user", "POST", {
          lat: String(lat),
          lng: String(lng),
          role: "user",
          accessToken,
          apiType: "updateUser",
        });

        if (res?.status >= 400) {
          throw new Error(res?.message || "Server rejected location");
        }

        lastSentRef.current = { lat, lng, accuracy, time: Date.now() };
        setLocationStatus("success");
        setLastLocationUpdate(new Date());
        setCurrentAccuracy(accuracy);
        setTimeout(() => setLocationStatus("idle"), 2000);
        return true;
      } catch (err) {
        console.log("❌ Failed to send location:", err);
        setLocationStatus("error");
        setTimeout(() => setLocationStatus("idle"), 3000);
        return false;
      } finally {
        inFlightRef.current = false;
      }
    },
    [accessToken, request]
  );

  // ----------------------------------------------------
  // HIGH ACCURACY (BEST EFFORT, NO AVERAGING DRIFT)
  // ----------------------------------------------------
  const getHighAccuracyLocation = useCallback(() => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Geolocation not supported"));
        return;
      }

      let best = null;
      let settled = false;

      const options = {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0, // always request a fresh fix, never stale cache
      };

      const clearAll = () => {
        clearTimeout(fallbackTimer);
        navigator.geolocation.clearWatch(watchId);
      };

      const format = (p) => ({
        lat: p.coords.latitude,
        lng: p.coords.longitude,
        latitude: p.coords.latitude,
        longitude: p.coords.longitude,
        accuracy: p.coords.accuracy,
        timestamp: p.timestamp,
      });

      const fallbackTimer = setTimeout(() => {
        if (settled) return;
        settled = true;
        clearAll();
        if (best) resolve(format(best));
        else reject(new Error("High accuracy timeout"));
      }, 12500);

      const watchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (settled) return;
          const { accuracy } = pos.coords;

          if (!best || accuracy < best.coords.accuracy) {
            best = pos;
          }

          // Resolve immediately once we have a sharp GPS/Wi-Fi fix (<= 30m)
          if (accuracy <= 30) {
            settled = true;
            clearAll();
            resolve(format(best));
          }
        },
        (err) => {
          if (settled) return;
          settled = true;
          clearAll();
          if (best) resolve(format(best));
          else reject(err);
        },
        options
      );
    });
  }, []);

  // ----------------------------------------------------
  // FALLBACK (STANDARD ACCURACY, FRESH FIX)
  // ----------------------------------------------------
  const getCurrentLocation = useCallback(() => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Geolocation not supported"));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude, accuracy } = pos.coords;
          resolve({
            lat: latitude,
            lng: longitude,
            latitude,
            longitude,
            accuracy,
            timestamp: pos.timestamp,
          });
        },
        (err) => reject(err),
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        }
      );
    });
  }, []);

  // ----------------------------------------------------
  // LOCATION STRATEGY
  // ----------------------------------------------------
  const tryGetLocation = useCallback(
    async (showNotificationOnFail = true, forceSend = false) => {
      try {
        setLocationError(null);

        let loc;
        try {
          loc = await getHighAccuracyLocation();
        } catch {
          loc = await getCurrentLocation();
        }

        const ok = await sendLocationToServer(
          loc.latitude,
          loc.longitude,
          loc.accuracy,
          forceSend
        );

        if (ok) {
          setLocationPermission("granted");
          setIsLocationEnabled(true);
          setShowLocationNotification(false);
          return true;
        }

        throw new Error("Save failed");
      } catch (err) {
        console.log("Location error:", err);

        if (err.code === 1) setLocationPermission("denied");

        setIsLocationEnabled(false);
        setLocationError(err);

        if (showNotificationOnFail) {
          setShowLocationNotification(true);
        }

        return false;
      }
    },
    [getHighAccuracyLocation, getCurrentLocation, sendLocationToServer]
  );

  // ----------------------------------------------------
  // CONTINUOUS WATCH + PERIODIC REFRESH (every 20s)
  // ----------------------------------------------------
  const startLocationUpdates = useCallback(() => {
    clearInterval(intervalRef.current);
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    if (navigator.geolocation) {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          if (document.visibilityState !== "visible") return;
          const { latitude, longitude, accuracy } = pos.coords;
          if (accuracy > 250) return; // avoid overwriting good GPS with coarse cell-tower jumps
          setLocationPermission("granted");
          setIsLocationEnabled(true);
          setShowLocationNotification(false);
          sendLocationToServer(latitude, longitude, accuracy);
        },
        () => {},
        {
          enableHighAccuracy: true,
          maximumAge: 0,
          timeout: 15000,
        }
      );
    }

    intervalRef.current = setInterval(() => {
      if (document.visibilityState === "visible") {
        tryGetLocation(false);
      }
    }, 20000);
  }, [sendLocationToServer, tryGetLocation]);

  // ----------------------------------------------------
  // RETRY LOGIC
  // ----------------------------------------------------
  const startRetryAttempts = useCallback(() => {
    clearInterval(retryIntervalRef.current);

    let retry = 0;
    const max = 5;

    retryIntervalRef.current = setInterval(async () => {
      retry++;
      const success = await tryGetLocation(false);
      if (success) {
        clearInterval(retryIntervalRef.current);
        startLocationUpdates();
      } else if (retry >= max) {
        clearInterval(retryIntervalRef.current);
      }
    }, 15000);
  }, [tryGetLocation, startLocationUpdates]);

  // ----------------------------------------------------
  // CLEANUP
  // ----------------------------------------------------
  const stopAll = useCallback(() => {
    clearInterval(intervalRef.current);
    clearInterval(retryIntervalRef.current);
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  // ----------------------------------------------------
  // INITIALIZE ON LOGIN / MOUNT & TAB FOCUS
  // ----------------------------------------------------
  useEffect(() => {
    if (!accessToken) return;

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        tryGetLocation(false, true);
      }
    };

    const init = async () => {
      if (!navigator.geolocation) {
        setLocationError(new Error("Geolocation not supported"));
        return;
      }

      if (navigator.permissions) {
        try {
          const p = await navigator.permissions.query({
            name: "geolocation",
          });
          setLocationPermission(p.state);
          p.onchange = () => setLocationPermission(p.state);
        } catch {}
      }

      const ok = await tryGetLocation(true, true);
      if (ok) startLocationUpdates();
      else startRetryAttempts();
    };

    init();
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      stopAll();
    };
  }, [accessToken]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    isLocationEnabled,
    locationPermission,
    showLocationNotification,
    lastLocationUpdate,
    locationError,
    currentAccuracy,
    locationStatus,

    retryLocation: tryGetLocation,
    dismissNotification: () => setShowLocationNotification(false),

    getHighAccuracyLocation,
    getCurrentLocation,
  };
};
