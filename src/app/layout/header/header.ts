import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'studio-header',
  imports: [RouterLink],
  template: `
    <header>
      <button
        type="button"
        aria-controls="studio-navigation"
        [attr.aria-expanded]="expanded()"
        [attr.aria-label]="expanded() ? 'Collapse navigation' : 'Expand navigation'"
        (click)="toggleNavigation.emit()"
      >
        <span aria-hidden="true">☰</span>
      </button>
      <a routerLink="/" class="brand">
        <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>
        JFramework <span class="brand-suffix">Studio</span>
      </a>
      <span class="tagline">Understand. Model. Transform. Evolve.</span>
    </header>
  `,
  styleUrl: './header.scss',
})
export class Header {
  readonly expanded = input.required<boolean>();
  readonly toggleNavigation = output<void>();
}
