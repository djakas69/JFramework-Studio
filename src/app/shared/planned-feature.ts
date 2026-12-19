import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

@Component({
  selector: 'studio-planned-feature',
  template: `
    <section>
      <p class="eyebrow">Planned functionality</p>
      <h1>{{ name }}</h1>
      <p>This feature is planned for a future release.</p>
    </section>
  `,
  styles: `
    section {
      padding: clamp(1.5rem, 5vw, 3rem);
      background: white;
      border: 1px solid var(--line);
      border-radius: 16px;
    }
    h1 {
      font-size: clamp(2rem, 5vw, 3rem);
      margin: 0.25rem 0 0.6rem;
      letter-spacing: -0.045em;
    }
    p:last-child {
      color: var(--muted);
    }
  `,
})
export class PlannedFeature {
  protected readonly name = inject(ActivatedRoute).snapshot.title;
}
