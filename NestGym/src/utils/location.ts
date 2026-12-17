import { PermissionsAndroid, Platform } from 'react-native';
import Geolocation from '@react-native-community/geolocation';

// One-shot position only (geofence check at punch time). Nothing is tracked in the background.
Geolocation.setRNConfiguration({
  skipPermissionRequests: true,
  authorizationLevel: 'whenInUse',
  locationProvider: 'playServices',
} as any);

export type Coords = { latitude: number; longitude: number; accuracy: number };

export async function askLocationPermission(): Promise<boolean> {
  if (Platform.OS === 'ios') {
    return new Promise(res =>
      Geolocation.requestAuthorization(
        () => res(true),
        () => res(false),
      ),
    );
  }
  const r = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
  );
  return r === PermissionsAndroid.RESULTS.GRANTED;
}

/** Best fix within the time budget (stops early once accuracy is good enough). */
export async function getPreciseLocation(
  targetAccuracy = 30,
  budgetMs = 12000,
): Promise<Coords> {
  if (!(await askLocationPermission()))
    throw new Error('Allow location access to continue');
  return new Promise((resolve, reject) => {
    let best: Coords | null = null;
    let done = false;
    let timer: ReturnType<typeof setTimeout>;
    const finish = (err?: any) => {
      if (done) return;
      done = true;
      Geolocation.clearWatch(watchId);
      clearTimeout(timer);
      if (best) resolve(best);
      else
        reject(
          new Error(
            err?.message ||
              'Could not get your location. Turn on GPS and try again.',
          ),
        );
    };
    const take = (c: Coords) => {
      if (!best || c.accuracy < best.accuracy) best = c;
      if (c.accuracy <= targetAccuracy) finish();
    };
    const watchId = Geolocation.watchPosition(
      p => take(p.coords as Coords),
      e => finish(e),
      { enableHighAccuracy: true, distanceFilter: 0 },
    );
    timer = setTimeout(() => finish(), budgetMs);
  });
}
