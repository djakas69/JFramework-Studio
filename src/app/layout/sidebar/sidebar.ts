import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { navigation } from '../../core/navigation';

@Component({
  selector: 'studio-sidebar',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav id="studio-navigation" aria-label="Main navigation">
      <p>Workspace</p>
      @for (item of items; track item.path) {
        <a
          [routerLink]="'/' + item.path"
          routerLinkActive="active"
          [routerLinkActiveOptions]="{ exact: true }"
          ariaCurrentWhenActive="page"
        >
          <span aria-hidden="true">{{ item.icon }}</span>{{ item.label }}
        </a>
      }
    </nav>
  `,
  styleUrl: './sidebar.scss',
})
export class Sidebar {
  protected readonly items = navigation;
}
