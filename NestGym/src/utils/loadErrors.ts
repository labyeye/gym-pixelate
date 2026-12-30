import { useContext, useSyncExternalStore } from 'react';
import { NavigationRouteContext } from '@react-navigation/native';

// Which data requests of a screen failed. useFetch writes here and Screen / Empty / StatCard read it,
// so a failed load never looks like "no records" or a real zero.
export interface LoadError {
  message: string;
  /** nothing was ever loaded, so an empty list or a 0 on screen is not real */
  noData: boolean;
  retry: () => void;
}
const NONE: LoadError[] = [];
const byRoute = new Map<string, Map<object, LoadError>>();
const snapshots = new Map<string, LoadError[]>();
const subs = new Set<() => void>();

export const useRouteKey = () => useContext(NavigationRouteContext)?.key ?? '';

export function setLoadError(route: string, id: object, e: LoadError | null) {
  const m = byRoute.get(route) || new Map<object, LoadError>();
  if (!e && !m.has(id)) return;
  if (e) m.set(id, e);
  else m.delete(id);
  if (m.size) {
    byRoute.set(route, m);
    snapshots.set(route, [...m.values()]);
  } else {
    byRoute.delete(route);
    snapshots.delete(route);
  }
  subs.forEach(f => f());
}

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
export function useLoadErrors(): LoadError[] {
  const route = useRouteKey();
  return useSyncExternalStore(subscribe, () => snapshots.get(route) || NONE);
}
export const useNothingLoaded = () => useLoadErrors().some(e => e.noData);
