'use client';

import { Component, type ReactNode } from 'react';

/** Decoration must never take the CRM down: on any error, show nothing. */
export class FestivalSafe extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn('[festival] turned off after an error:', error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
