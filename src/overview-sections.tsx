import React, { useId, useLayoutEffect, useRef, useState } from 'react';

export type OverviewSection = { id: string; label: string; content: React.ReactNode };
const minimum = 64;
const maximum = 1200;

export function sectionPairHeights(before: number, after: number, delta: number) {
  const upper = Math.max(minimum, Math.min(maximum, before + delta));
  const lower = Math.max(minimum, Math.min(maximum, after - (upper - before)));
  return { before: Math.round(upper), after: Math.round(lower) };
}

export function OverviewSections({ sections, heights, change, bottomSection, revealSection, revealKey, compact = false }: {
  sections: OverviewSection[];
  heights: Record<string, number>;
  change: (id: string, height: number | undefined) => void;
  bottomSection?: string;
  revealSection?: string;
  revealKey?: string;
  compact?: boolean;
}) {
  const instance = useId();
  const bodies = useRef(new Map<string, HTMLDivElement>());
  const scrollport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointer: number; y: number; before: string; after: string; upper: number; lower: number; originalUpper?: number; originalLower?: number } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  useLayoutEffect(() => {
    if (compact || !revealSection || !revealKey) return;
    const container = scrollport.current, body = bodies.current.get(revealSection);
    if (!container || !body || !container.contains(body) || container.clientHeight <= 0) return;
    const target = body.getBoundingClientRect();
    if (target.height <= 0) return;
    const top = container.getBoundingClientRect().top + container.clientTop;
    const bottom = top + container.clientHeight;
    // Reveal only inside this sidebar. Repeated snapshots must not follow the
    // question or disturb the user's page, chat position, focus or saved sizes.
    const delta = target.top < top || target.height > container.clientHeight
      ? target.top - top : target.bottom > bottom ? target.bottom - bottom : 0;
    if (delta) container.scrollTop = Math.max(0, Math.min(container.scrollHeight - container.clientHeight, container.scrollTop + delta));
  }, [compact, revealSection, revealKey]);
  const measure = (id: string) => bodies.current.get(id)?.getBoundingClientRect().height || heights[id] || minimum;
  const resize = (before: string, after: string, upper: number, lower: number, delta: number) => {
    const size = sectionPairHeights(upper, lower, delta);
    change(before, size.before); change(after, size.after);
  };
  const cancel = () => {
    const previous = drag.current; drag.current = null; setDragging(null);
    if (previous) { change(previous.before, previous.originalUpper); change(previous.after, previous.originalLower); }
  };
  const bottom = sections.at(-1)?.id === bottomSection ? sections.at(-1) : undefined;
  const scrolling = bottom ? sections.slice(0, -1) : sections;
  const renderSection = (section: OverviewSection) => {
    const height = heights[section.id];
    return <section className={`overview-section${section === bottom ? ' overview-section-bottom' : ''}`} data-section={section.id} aria-label={section.label}>
        <div id={`${instance}-${section.id}`} ref={node => { if (node) bodies.current.set(section.id, node); else bodies.current.delete(section.id); }} className={`overview-section-body${height === undefined ? '' : ' sized'}`} style={height === undefined ? undefined : { '--section-height': `${Math.max(minimum, Math.min(maximum, height))}px` } as React.CSSProperties}>
          {section.content}
        </div>
      </section>;
  };
  const renderDivider = (section: OverviewSection, next: OverviewSection) => {
    const height = heights[section.id];
    return <div role="separator" tabIndex={0} aria-orientation="horizontal" aria-label={`Resize ${section.label} and ${next.label}`} aria-controls={`${instance}-${section.id} ${instance}-${next.id}`} aria-valuemin={minimum} aria-valuemax={maximum} aria-valuenow={height === undefined ? undefined : Math.round(height)} aria-valuetext={height === undefined ? 'Automatic height' : `${Math.round(height)} pixels`}
        className={`overview-section-divider${dragging === section.id ? ' resizing' : ''}`}
        title="Drag to resize sections; use Up/Down arrows, Home/End; double-click to reset"
        onPointerDown={event => {
          if (event.button !== 0 || !event.isPrimary) return;
          try { event.currentTarget.setPointerCapture(event.pointerId); } catch { return; }
          event.preventDefault(); event.currentTarget.focus({ preventScroll: true });
          drag.current = { pointer: event.pointerId, y: event.clientY, before: section.id, after: next.id, upper: measure(section.id), lower: measure(next.id), originalUpper: heights[section.id], originalLower: heights[next.id] };
          setDragging(section.id);
        }}
        onPointerMove={event => {
          const current = drag.current;
          if (current?.pointer === event.pointerId) resize(current.before, current.after, current.upper, current.lower, event.clientY - current.y);
        }}
        onPointerUp={event => {
          if (drag.current?.pointer !== event.pointerId) return;
          drag.current = null; setDragging(null); event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onPointerCancel={cancel} onLostPointerCapture={cancel}
        onDoubleClick={() => { change(section.id, undefined); change(next.id, undefined); }}
        onKeyDown={event => {
          if (event.key === 'Escape' && drag.current) { event.preventDefault(); cancel(); return; }
          const delta = event.key === 'ArrowUp' ? -(event.shiftKey ? 64 : 16) : event.key === 'ArrowDown' ? (event.shiftKey ? 64 : 16) : event.key === 'Home' ? -maximum * 2 : event.key === 'End' ? maximum * 2 : null;
          if (delta === null) return;
          event.preventDefault(); resize(section.id, next.id, measure(section.id), measure(next.id), delta);
        }} />;
  };
  return <div className="overview-sections">
    <div className="overview-scroll-sections" ref={scrollport}>{scrolling.map((section, index) => <React.Fragment key={section.id}>
      {renderSection(section)}
      {scrolling[index + 1] && renderDivider(section, scrolling[index + 1])}
    </React.Fragment>)}</div>
    {bottom && <>
      {!!scrolling.length && renderDivider(scrolling[scrolling.length - 1], bottom)}
      {renderSection(bottom)}
    </>}
  </div>;
}
