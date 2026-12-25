import type { FocusEvent } from 'react';

export function focusMovedOutside({ currentTarget, relatedTarget }: FocusEvent) {
  return !!relatedTarget && !currentTarget.contains(relatedTarget);
}
