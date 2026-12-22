import { Component } from '@angular/core';
import { version } from '../../../../package.json';

@Component({
  selector: 'studio-footer',
  template: `<footer>
    <strong>JFramework Studio · v{{ version }}</strong>
    <span>Understand. Model. Transform. Evolve.</span>
  </footer>`,
  styles: `
    footer {
      display: flex;
      flex-wrap: wrap;
      gap: 0.45rem 1rem;
      justify-content: space-between;
      padding: 1rem 0;
      border-top: 1px solid var(--line);
      color: var(--muted);
      font-size: 0.78rem;
    }
    strong {
      color: var(--ink);
      font-weight: 650;
    }
  `,
})
export class Footer {
  protected readonly version = version;
}
