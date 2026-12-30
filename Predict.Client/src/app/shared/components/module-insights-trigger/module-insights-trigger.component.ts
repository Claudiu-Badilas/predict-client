import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';

@Component({
  selector: 'p-module-insights-trigger',
  template: `
    <button
      type="button"
      [attr.aria-label]="label()"
      (click)="activated.emit()"
    ></button>
  `,
  styles: `
    :host {
      display: contents;
    }
    button {
      position: absolute;
      z-index: 1;
      inset: 0;
      width: 100%;
      padding: 0;
      border: 0;
      border-radius: inherit;
      background: transparent;
      box-shadow: none;
      cursor: pointer;
    }
    button:hover,
    button:active {
      background: transparent;
      box-shadow: none;
      transform: none;
    }
    button:focus-visible {
      outline: 2px solid #fff;
      outline-offset: -5px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModuleInsightsTriggerComponent {
  readonly label = input.required<string>();
  readonly activated = output<void>();
}
