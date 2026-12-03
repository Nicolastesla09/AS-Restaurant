import React from 'react';
import { webglAvailable } from '../../diorama/webgl.ts';

const FALLBACK = {
  vi: 'Không thể hiển thị cảnh 3D trên thiết bị này (WebGL không khả dụng). Các phần khác của ứng dụng vẫn hoạt động bình thường.',
  en: 'The 3D scene cannot be shown on this device (WebGL is unavailable). The rest of the app keeps working.',
  retry: 'Thử lại',
};

const SceneFallback: React.FC<{ onRetry?: () => void }> = ({ onRetry }) => (
  <section
    role="alert"
    data-testid="scene-fallback"
    className="rounded-2xl border border-[#5E463E]/20 bg-[#FFFDF9] px-5 py-6 text-[#241916]"
  >
    <p className="text-sm font-semibold">{FALLBACK.vi}</p>
    <p lang="en" className="mt-1 text-xs text-[#5E463E]">{FALLBACK.en}</p>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 min-h-[44px] px-4 rounded-xl border border-[#C24522]/30 text-sm font-semibold text-[#C24522]"
      >
        {FALLBACK.retry}
      </button>
    )}
  </section>
);

interface BoundaryState {
  error: Error | null;
}

/** Catches errors thrown while a 3D scene mounts or renders (for example WebGL context creation failing). */
class SceneErrorBoundary extends React.Component<{ children: React.ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidCatch(error: Error): void {
    console.error('3D scene failed:', error);
  }

  render(): React.ReactNode {
    if (this.state.error) return <SceneFallback onRetry={() => this.setState({ error: null })} />;
    return this.props.children;
  }
}

/** Wrap a scene (legacy or Mini Phoenix): shows a short Vietnamese message when WebGL is missing or the scene throws. */
export const SceneGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const ok = React.useMemo(() => webglAvailable(), []);
  if (!ok) return <SceneFallback />;
  return <SceneErrorBoundary>{children}</SceneErrorBoundary>;
};
