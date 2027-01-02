import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ApiConfigService } from 'src/app/core/services/api-config.service';
import { ServerStatusService } from 'src/app/core/services/server-status.service';
import { ToastStore } from 'src/app/core/toast-notifications/toast.store';
import { ToastType } from 'src/app/core/toast-notifications/models/toast-type.model';
import { TopBarComponent } from 'src/app/shared/components/top-bar/top-bar.component';

@Component({
  selector: 'p-settings',
  imports: [CommonModule, ReactiveFormsModule, TopBarComponent],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsComponent {
  private readonly apiConfig = inject(ApiConfigService);
  private readonly serverStatus = inject(ServerStatusService);
  private readonly toastStore = inject(ToastStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly form = new FormGroup({
    apiUrl: new FormControl(this.apiConfig.apiBaseUrl() ?? '', {
      nonNullable: true,
    }),
  });
  readonly apiUrl = this.form.controls.apiUrl;
  readonly savedApiUrl = this.apiConfig.apiBaseUrl;
  readonly useLocalData = this.apiConfig.useLocalData;
  readonly error = signal<string | null>(null);
  readonly testingConnection = signal(false);
  readonly connectionResult = signal<'connected' | 'failed' | null>(null);

  saveUrl(): void {
    try {
      const savedUrl = this.apiConfig.saveApiBaseUrl(this.apiUrl.value);
      this.apiUrl.setValue(savedUrl);
      this.error.set(null);
      this.connectionResult.set(null);
      this.toastStore.show(
        'Predict API URL saved on this device.',
        ToastType.Success,
      );
      this.testConnection();
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Could not save the API URL.';
      this.error.set(message);
      this.toastStore.show(message, ToastType.Error);
    }
  }

  testConnection(): void {
    if (!this.savedApiUrl() || this.testingConnection() || this.useLocalData())
      return;

    this.error.set(null);
    this.connectionResult.set(null);
    this.testingConnection.set(true);
    this.serverStatus
      .checkHealthNow()
      .pipe(
        finalize(() => this.testingConnection.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((isReachable) => {
        this.connectionResult.set(isReachable ? 'connected' : 'failed');
      });
  }

  setLocalDataMode(enabled: boolean): void {
    this.apiConfig.setLocalDataMode(enabled);
    this.connectionResult.set(null);
    this.toastStore.show(
      enabled
        ? 'Offline mode enabled. API checks and requests are paused.'
        : 'Offline mode disabled. API requests are enabled.',
      ToastType.Info,
    );
  }

  clearUrl(): void {
    this.apiConfig.clearApiBaseUrl();
    this.apiUrl.setValue('');
    this.serverStatus.markUnreachable();
    this.error.set(null);
    this.connectionResult.set(null);
    this.toastStore.show('Saved Predict API URL cleared.', ToastType.Info);
  }
}
