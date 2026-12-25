import { useCallback, useState } from 'react';

export function useResettableState<T>(initialValue: T, resetKey: unknown) {
  const [state, setState] = useState({ resetKey, value: initialValue });
  const stale = state.resetKey !== resetKey;
  if (stale) setState({ resetKey, value: initialValue });
  const setValue = useCallback((value: T) => setState((current) => ({ ...current, value })), []);
  return [stale ? initialValue : state.value, setValue] as const;
}
