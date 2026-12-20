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
          [routerLinkActiveOptions]="
            item.path === 'dependencies' ||
            item.path === 'model-explorer' ||
            item.path === 'ai-workspace' ||
            item.path === 'analysis'
              ? nestedMatch
              : pageMatch
          "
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
  protected readonly pageMatch = {
    paths: 'exact',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored',
  } as const;
  protected readonly nestedMatch = { ...this.pageMatch, paths: 'subset' } as const;
}
