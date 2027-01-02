import { CommonModule } from '@angular/common';
import {
  Component,
  computed,
  inject,
  ChangeDetectionStrategy,
  input,
  signal,
} from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { AccessService } from 'src/app/core/access/access.service';
import { ApiConfigService } from 'src/app/core/services/api-config.service';
import { ThemeService } from 'src/app/core/services/theme.service';
import { ServerStatusService } from 'src/app/core/services/server-status.service';
import { PlatformToggleComponent } from '../platform-toggle/platform-toggle.component';

@Component({
  selector: 'p-top-bar',
  templateUrl: './top-bar.component.html',
  styleUrl: './top-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, PlatformToggleComponent],
})
export class TopBarComponent {
  readonly hasModuleNavContent = input<boolean>(false);
  readonly hasFiltersContent = input<boolean>(false);

  private readonly themeService = inject(ThemeService);
  private readonly serverStatusService = inject(ServerStatusService);
  private readonly apiConfigService = inject(ApiConfigService);
  private readonly accessService = inject(AccessService);
  private readonly router = inject(Router);
  readonly localDataMode = this.apiConfigService.useLocalData;
  readonly serverIsReachable = this.serverStatusService.isReachable;
  readonly apiIsConfigured = computed(
    () => this.apiConfigService.apiBaseUrl() !== null,
  );
  readonly serverStatusLabel = computed(() => {
    if (this.apiConfigService.useLocalData()) return 'Using local data';
    if (!this.apiIsConfigured()) return 'API URL not configured';
    return this.serverIsReachable() ? 'Server reachable' : 'Server unreachable';
  });
  readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  readonly hasAccess = computed(() => {
    this.currentUrl();
    return this.accessService.hasValidAccessKey();
  });

  modules = [
    { label: 'Loan', icon: 'home', url: '/loan' },
    { label: 'Transac.', icon: 'wallet', url: '/transactions' },
    { label: 'Receipts', icon: 'receipt', url: '/receipts' },
    { label: 'Goals', icon: 'calendar', url: '/daily-goals' },
    { label: 'Students', icon: 'students', url: '/students' },
    { label: 'Settings', icon: 'settings', url: '/settings' },
  ];

  readonly isMenuOpen = signal(false);
  readonly isFilterPanelOpen = signal(false);
  readonly isAnimating = signal(false);
  readonly isMobileControlsOpen = computed(
    () => this.isMenuOpen() || this.isFilterPanelOpen(),
  );

  constructor() {
    this.serverStatusService.startMonitoring();
  }

  isActiveRoute(url: string): boolean {
    if (url === '/') {
      return this.currentUrl() === '/';
    }
    return this.currentUrl().startsWith(url);
  }

  /** Toggle the mobile navigation and filter panel together. */
  toggleMobileControls() {
    if (this.isAnimating()) return;

    const shouldOpen = !this.isMobileControlsOpen();
    this.isMenuOpen.set(shouldOpen);
    this.isFilterPanelOpen.set(shouldOpen && this.hasFiltersContent());

    if (this.isFilterPanelOpen()) {
      this.isAnimating.set(true);
      requestAnimationFrame(() => {
        this.isAnimating.set(false);
      });
    }
  }

  /**
   * Close the mobile navigation menu
   */
  closeMenu() {
    this.isMenuOpen.set(false);
  }

  /**
   * Toggle the filter panel
   * When filter button is clicked:
   * 1. If menu is open, close it
   * 2. Toggle filter panel
   */
  toggleFilterPanel() {
    if (this.isAnimating()) return;

    // Close menu when opening filter
    if (this.isMenuOpen()) {
      this.closeMenu();
    }

    this.isFilterPanelOpen.update((open) => !open);

    // Trigger animation state
    if (this.isFilterPanelOpen()) {
      this.isAnimating.set(true);
      // Use requestAnimationFrame for smoother animation
      requestAnimationFrame(() => {
        this.isAnimating.set(false);
      });
    }
  }

  onNavigateTo(url: string): void {
    void this.router.navigateByUrl(url);
  }

  getThemeIconPath(icon: string): string {
    return `assets/icons/${this.themeService.iconTheme()}/${icon}.svg`;
  }
}
