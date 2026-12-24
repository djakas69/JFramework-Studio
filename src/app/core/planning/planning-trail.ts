import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { PlanningStore } from './planning-store';

@Component({
  selector: 'studio-planning-trail',
  imports: [RouterLink],
  template: `
    @if (context(); as linked) {
      <aside aria-label="Planning context">
        <div>
          <strong>{{ linked.request.title }}</strong> · {{ linked.request.id }} ·
          {{ linked.plan.id }}
          @if (linked.item) {
            <p>{{ linked.item.id }} · {{ linked.item.operation }} · {{ linked.item.proposal }}</p>
          }
          @if (linked.stale) {
            <p>Analysis needs revalidation. Inspect the active revision before continuing.</p>
          } @else if (linked.item) {
            <small
              >Plan context only. Each semantic decision requires explicit developer review.</small
            >
          }
        </div>
        <a
          routerLink="/business-requests"
          [queryParams]="{
            project: linked.project,
            request: linked.request.id,
            plan: linked.plan.id,
            item: linked.item?.id,
          }"
          [fragment]="linked.item?.id"
          >Return to change plan</a
        >
      </aside>
    }
  `,
  styles: `
    aside {
      display: flex;
      flex-wrap: wrap;
      gap: 0.45rem 1rem;
      align-items: center;
      justify-content: space-between;
      font-size: 0.88rem;
      background: #e5f3f0;
      color: #163d40;
      border-inline-start: 3px solid #096b65;
      padding: 0.8rem;
      margin-bottom: 1rem;
      overflow-wrap: anywhere;
    }
    p {
      margin: 0.32rem 0;
    }
    a {
      color: #005d58;
      font-weight: 650;
    }
  `,
})
export class PlanningTrail {
  private readonly store = inject(PlanningStore);
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap);
  protected readonly context = computed(() => {
    const params = this.params();
    const project = this.store.projects.project()?.metadata.id;
    if (!params || !project || params.get('project') !== project) return null;
    const request = this.store.requests().find((value) => value.id === params.get('request'));
    const plan = request?.plan;
    if (!request || !plan || plan.id !== params.get('plan')) return null;
    const item = plan.items.find((value) => value.id === params.get('item'));
    if (params.get('item') && !item) return null;
    return { request, plan, item, project, stale: this.store.stale(plan) };
  });
}
