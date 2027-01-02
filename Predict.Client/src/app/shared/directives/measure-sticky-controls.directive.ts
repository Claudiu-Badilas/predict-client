import {
  afterNextRender,
  DestroyRef,
  Directive,
  ElementRef,
  inject,
} from '@angular/core';

@Directive({
  selector: '[measureStickyControls]',
})
export class MeasureStickyControlsDirective {
  private readonly element = inject(ElementRef<HTMLElement>).nativeElement;
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    afterNextRender(() => {
      const page = this.element.parentElement;
      if (!page) return;

      const updateHeight = () => {
        page.style.setProperty(
          '--loan-controls-height',
          `${this.element.getBoundingClientRect().height}px`,
        );
      };

      updateHeight();
      if (typeof ResizeObserver === 'undefined') return;

      const observer = new ResizeObserver(updateHeight);
      observer.observe(this.element);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}
