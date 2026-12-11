import React, { useEffect, useState, type RefObject } from 'react';

type MobileChatJumpProps = {
  compact: boolean;
  conversationRef: RefObject<HTMLDivElement | null>;
  conversationId: string;
};

export function MobileChatJump({ compact, conversationRef, conversationId }: MobileChatJumpProps) {
  const [ready, setReady] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const [showBottom, setShowBottom] = useState(false);
  const [viewport, setViewport] = useState<{ left: number; top: number; width: number; height: number } | null>(null);

  const readViewport = () => {
    const visible = window.visualViewport;
    if (visible && Number.isFinite(visible.offsetLeft) && Number.isFinite(visible.offsetTop)
      && Number.isFinite(visible.width) && visible.width > 0
      && Number.isFinite(visible.height) && visible.height > 0) {
      return { left: visible.offsetLeft, top: visible.offsetTop, width: visible.width, height: visible.height };
    }
    // Keep an explicit viewport-sized box even without usable visual bounds.
    // Implicit right/bottom edges can follow an expanded fixed-position viewport.
    const rootWidth = window.document?.documentElement?.clientWidth;
    const width = typeof rootWidth === 'number' && Number.isFinite(rootWidth) && rootWidth > 0 ? rootWidth : window.innerWidth;
    return { left: 0, top: 0, width, height: window.innerHeight };
  };

  const measure = () => {
    const conversation = conversationRef.current;
    if (!conversation) return;
    const { top, bottom } = conversation.getBoundingClientRect();
    // Mobile browsers can show a smaller, offset portion of the layout viewport.
    // Use those same visible bounds for button placement and end visibility.
    const visible = readViewport();
    const visibleTop = visible.top;
    const visibleBottom = visibleTop + visible.height;
    setViewport(previous => previous?.left === visible?.left && previous?.top === visible?.top
      && previous?.width === visible?.width && previous?.height === visible?.height ? previous : visible);
    setShowTop(top <= visibleTop);
    setShowBottom(bottom < visibleTop || bottom > visibleBottom);
  };

  useEffect(() => {
    if (!compact || !conversationId) return;
    const conversation = conversationRef.current;
    setReady(!!conversation);
    if (!conversation) return;

    measure();
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    const visualViewport = window.visualViewport;
    visualViewport?.addEventListener('scroll', measure, { passive: true });
    visualViewport?.addEventListener('resize', measure);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(conversation);
    if (conversation.parentElement) observer?.observe(conversation.parentElement);
    return () => {
      window.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      visualViewport?.removeEventListener('scroll', measure);
      visualViewport?.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [compact, conversationId, conversationRef]);

  if (!compact || !conversationId || !ready) return null;
  return <div className={viewport ? 'mobile-chat-jump viewport-bounds' : 'mobile-chat-jump'} style={viewport ? {
    '--jump-viewport-left': `${viewport.left}px`,
    '--jump-viewport-top': `${viewport.top}px`,
    '--jump-viewport-width': `${viewport.width}px`,
    '--jump-viewport-height': `${viewport.height}px`,
  } as React.CSSProperties : undefined}>
    {showTop && <button className="mobile-chat-jump-top" type="button" onClick={() => {
      if (!conversationRef.current) return;
      window.scrollTo({ top: 0, behavior: 'instant' });
      measure();
    }}>Jump to top</button>}
    {showBottom && <button className="mobile-chat-jump-bottom" type="button" onClick={() => {
      const conversation = conversationRef.current;
      if (!conversation) return;
      // Reveal the latest history and input without focusing it or opening the keyboard.
      const end = conversation.parentElement?.querySelector<HTMLElement>('.composer') || conversation;
      const visible = readViewport();
      const top = Math.max(0, end.getBoundingClientRect().bottom + window.scrollY
        - visible.top - visible.height);
      window.scrollTo({ top, behavior: 'instant' });
      measure();
    }}>Jump to bottom</button>}
  </div>;
}
