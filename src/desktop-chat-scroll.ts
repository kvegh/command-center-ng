type ScrollPosition = { scrollTop: number; scrollHeight: number; clientHeight: number };

// A layout-induced scroll is not a request to resume following live output.
// Keep that decision tied to the reader's wheel, keyboard or scrollbar gesture.
export class DesktopChatScrollIntent {
  private direction = 0;
  private previousTop = 0;
  private previousHeight = 0;
  private previousClientHeight = 0;
  private pointer: { y: number; touch: boolean; top: number; following: boolean; moved: boolean } | null = null;

  reset(position: ScrollPosition) {
    this.direction = 0;
    this.pointer = null;
    this.remember(position);
  }

  remember(position: ScrollPosition) {
    this.previousTop = position.scrollTop;
    this.previousHeight = position.scrollHeight;
    this.previousClientHeight = position.clientHeight;
  }

  move(direction: number) {
    this.direction = Math.sign(direction);
    return this.direction;
  }

  private nestedScrollConsumes(target: EventTarget | null, container: HTMLElement, direction: number) {
    for (let node = target as HTMLElement | null; node && node !== container; node = node.parentElement) {
      if (node.nodeType !== 1 || !['auto', 'scroll', 'overlay'].includes(getComputedStyle(node).overflowY)) continue;
      if (direction < 0 ? node.scrollTop > 0 : node.scrollTop + node.clientHeight < node.scrollHeight - 1) return true;
    }
    return false;
  }

  wheel(direction: number, target: EventTarget | null, container: HTMLElement) {
    return this.nestedScrollConsumes(target, container, direction) ? 0 : this.move(direction);
  }

  key(event: { key: string; shiftKey: boolean; ctrlKey: boolean; altKey: boolean; metaKey: boolean; target: EventTarget | null }) {
    const target = event.target as HTMLElement | null;
    if (event.ctrlKey || event.altKey || event.metaKey || target?.closest?.('input, textarea, select, button, a, summary, [contenteditable="true"]')) return 0;
    if (['ArrowUp', 'PageUp', 'Home'].includes(event.key) || (event.key === ' ' && event.shiftKey)) return this.move(-1);
    if (['ArrowDown', 'PageDown', 'End', ' '].includes(event.key)) return this.move(1);
    return 0;
  }

  startPointer(y: number, touch: boolean, position: ScrollPosition, following: boolean) {
    this.direction = touch ? 0 : 1;
    this.pointer = { y, touch, top: position.scrollTop, following, moved: false };
  }

  movePointer(y: number, target: EventTarget | null, container: HTMLElement) {
    if (!this.pointer) return 0;
    const direction = (y - this.pointer.y) * (this.pointer.touch ? -1 : 1);
    this.pointer.y = y;
    this.pointer.moved ||= direction !== 0;
    return this.nestedScrollConsumes(target, container, direction) ? 0 : this.move(direction);
  }

  endPointer(position: ScrollPosition) {
    const pointer = this.pointer;
    this.pointer = null;
    // A thumb press without movement is a click, not a reading/follow request.
    if (pointer && !pointer.touch && !pointer.moved && position.scrollTop === pointer.top) {
      this.direction = 0;
      return pointer.following;
    }
  }

  // Pointer release/cancel can precede the final native scroll event.
  finish() { this.direction = 0; }

  read(position: ScrollPosition, following: boolean) {
    const movedUp = position.scrollTop < this.previousTop - .5;
    const atEnd = position.scrollHeight - position.scrollTop - position.clientHeight <= 1;
    const layoutChanged = position.scrollHeight !== this.previousHeight || position.clientHeight !== this.previousClientHeight;
    const readerMovedUp = this.direction < 0 || (movedUp && !layoutChanged);
    const next = !readerMovedUp && (following || (atEnd && this.direction > 0));
    this.remember(position);
    return next;
  }
}
