import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'studio-dependency-views',
  imports: [RouterLink],
  template: `
    <nav aria-label="Dependency views">
      <a
        routerLink="/dependencies"
        [queryParams]="params()"
        [attr.aria-current]="view() === 'references' ? 'page' : null"
        >Reference Explorer</a
      >
      <a
        routerLink="/dependencies/graph"
        [queryParams]="params()"
        [attr.aria-current]="view() === 'graph' ? 'page' : null"
        >Dependency Graph</a
      >
      <a
        routerLink="/dependencies/impact"
        [queryParams]="params()"
        [attr.aria-current]="view() === 'impact' ? 'page' : null"
        >Change Impact Analysis</a
      >
    </nav>
  `,
  styles: `
    nav {
      display: flex;
      flex-wrap: wrap;
      gap: 0.3rem;
      padding: 0.3rem;
      background: white;
      border: 1px solid var(--line);
      border-radius: 9px;
      width: fit-content;
    }
    a {
      border-radius: 6px;
      padding: 0.4rem 0.7rem;
      text-decoration: none;
      font-size: 0.87rem;
      font-weight: 650;
      color: var(--muted);
    }
    a:hover,
    a[aria-current] {
      background: #e2f5f0;
      color: #005e57;
    }
  `,
})
export class DependencyViews {
  readonly view = input.required<'references' | 'graph' | 'impact'>();
  readonly params = input<{ revision: number; element: number } | null>(null);
}
