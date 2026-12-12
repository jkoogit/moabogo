export type OfflineCategory = 'NETWORK' | 'SERVICE' | 'MANUAL';

export type OfflineServiceCode =
  | 'DB_SERVICE'
  | 'EXTERNAL_API'
  | 'TRAFFIC_SURGE'
  | 'RESOURCE_LOAD'
  | 'SYSTEM_CONTROL'
  | 'UNKNOWN';

export interface OfflineState {
  isOffline: boolean;
  category: OfflineCategory | null;
  serviceCode?: OfflineServiceCode;
  message?: string;
  updatedAt: number;
}

type OfflineListener = (state: OfflineState) => void;

const INITIAL_STATE: OfflineState = {
  isOffline: false,
  category: null,
  updatedAt: Date.now(),
};

let currentState: OfflineState = { ...INITIAL_STATE };
const listeners = new Set<OfflineListener>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener(currentState);
  }
}

export function getOfflineState(): OfflineState {
  return currentState;
}

export function subscribeOfflineState(listener: OfflineListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function enterOffline(
  category: OfflineCategory,
  options?: { serviceCode?: OfflineServiceCode; message?: string },
): void {
  if (
    currentState.isOffline &&
    currentState.category === category &&
    currentState.serviceCode === options?.serviceCode
  ) {
    return;
  }

  currentState = {
    isOffline: true,
    category,
    serviceCode: options?.serviceCode,
    message: options?.message,
    updatedAt: Date.now(),
  };
  notifyListeners();
}

export function exitOffline(): void {
  if (!currentState.isOffline) {
    return;
  }

  currentState = {
    isOffline: false,
    category: null,
    serviceCode: undefined,
    message: undefined,
    updatedAt: Date.now(),
  };
  notifyListeners();
}

export function isHealthCheckUrl(url: string): boolean {
  return /\/api\/v1\/health\b|\/health\b/i.test(url);
}
