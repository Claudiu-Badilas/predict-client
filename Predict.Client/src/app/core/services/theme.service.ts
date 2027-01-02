import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, signal } from '@angular/core';

export type Theme = 'light' | 'dark';

const THEME_STORAGE_KEY = 'theme';
const THEMES: readonly Theme[] = ['light', 'dark'];
const THEME_LABELS: Record<Theme, string> = {
  light: 'Light',
  dark: 'Dark',
};

function isTheme(value: string | null | undefined): value is Theme {
  return (
    value === 'light' || value === 'dark'
  );
}

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly view = this.document.defaultView;
  private readonly themeSignal = signal<Theme>('light');

  readonly theme = this.themeSignal.asReadonly();
  readonly themeLabel = computed(() => THEME_LABELS[this.themeSignal()]);
  readonly iconTheme = computed(() =>
    this.themeSignal(),
  );

  constructor() {
    const savedTheme = this.view?.localStorage.getItem(THEME_STORAGE_KEY);

    if (isTheme(savedTheme)) {
      this.applyTheme(savedTheme);
    } else {
      this.applyTheme('light');
    }
  }

  toggleTheme(): void {
    const currentIndex = THEMES.indexOf(this.getCurrentTheme());
    this.setTheme(THEMES[(currentIndex + 1) % THEMES.length]);
  }

  setTheme(theme: Theme): void {
    this.view?.localStorage.setItem(THEME_STORAGE_KEY, theme);
    this.applyTheme(theme);
  }

  getCurrentTheme(): Theme {
    return this.themeSignal();
  }

  private applyTheme(theme: Theme): void {
    this.themeSignal.set(theme);
    this.document.documentElement.setAttribute('data-theme', theme);
  }
}
