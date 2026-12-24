import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { PlanningTrail } from './core/planning/planning-trail';
import { Footer } from './layout/footer/footer';
import { Header } from './layout/header/header';
import { Sidebar } from './layout/sidebar/sidebar';

@Component({
  selector: 'app-root',
  imports: [Footer, Header, Sidebar, RouterOutlet, PlanningTrail],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly hasPlanContext = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(
      map((params) => params.has('plan') && params.has('request')),
    ),
  );
  private readonly compactViewport = window.matchMedia('(max-width: 760px)');
  protected readonly compact = signal(this.compactViewport.matches);
  protected readonly desktopNavigationOpen = signal(true);
  protected readonly mobileNavigationOpen = signal(false);

  constructor() {
    const onViewportChange = (event: MediaQueryListEvent) => this.compact.set(event.matches);
    this.compactViewport.addEventListener('change', onViewportChange);
    inject(DestroyRef).onDestroy(() => {
      this.compactViewport.removeEventListener('change', onViewportChange);
    });

    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        if (this.compact() && this.mobileNavigationOpen()) {
          this.mobileNavigationOpen.set(false);
          document.getElementById('main-content')?.focus();
        }
      });
  }

  protected toggleNavigation(): void {
    const navigationOpen = this.compact() ? this.mobileNavigationOpen : this.desktopNavigationOpen;
    navigationOpen.update((open) => !open);
  }
}
