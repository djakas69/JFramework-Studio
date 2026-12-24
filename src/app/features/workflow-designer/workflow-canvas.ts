import {
  afterNextRender,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import cytoscape, {
  type Core,
  type ElementDefinition,
  type Position,
  type StylesheetJson,
} from 'cytoscape';
import { drawingEdges, workflowPositions } from './workflow-layout';
import type { WorkflowDiagram } from './workflow-projection';

const styles: StylesheetJson = [
  {
    selector: 'node',
    style: {
      shape: 'round-rectangle',
      width: 172,
      height: 48,
      'background-color': '#f6f9fc',
      'border-color': '#557c96',
      'border-width': 2,
      color: '#18334a',
      label: 'data(label)',
      'font-size': 14,
      'text-valign': 'center',
      'text-halign': 'center',
      'text-wrap': 'wrap',
      'text-max-width': '152px',
    },
  },
  {
    selector: '.start, .end',
    style: {
      shape: 'round-rectangle',
      'background-color': '#dff4ef',
      'border-color': '#247c6e',
      width: 94,
      height: 42,
    },
  },
  {
    selector: '.decision',
    style: {
      shape: 'round-diamond',
      'background-color': '#fff2d6',
      'border-color': '#94702b',
      width: 176,
      height: 68,
      'text-max-width': '112px',
    },
  },
  {
    selector: '.exception',
    style: {
      'background-color': '#fff1ed',
      'border-color': '#a5543b',
      'border-style': 'dashed',
    },
  },
  {
    selector: 'edge',
    style: {
      width: 2,
      'curve-style': 'bezier',
      'target-arrow-shape': 'triangle',
      'line-color': '#557c96',
      'target-arrow-color': '#557c96',
      'control-point-step-size': 26,
    },
  },
  {
    selector: 'edge.conditional',
    style: {
      label: 'data(label)',
      'font-size': 13,
      'font-weight': 600,
      'text-background-opacity': 1,
      'text-background-color': '#fff',
      'text-background-shape': 'roundrectangle',
      'text-background-padding': '3px',
      'text-margin-y': -6,
      color: '#18334a',
    },
  },
  {
    selector: 'edge.sequence',
    style: {
      'line-style': 'dashed',
      'line-dash-pattern': [5, 4],
      'line-color': '#607b8b',
      'target-arrow-color': '#607b8b',
      events: 'no',
    },
  },
  { selector: 'node.chosen', style: { 'border-width': 4, 'border-color': '#00756b' } },
  {
    selector: 'edge.chosen',
    style: { width: 4, 'line-color': '#00756b', 'target-arrow-color': '#00756b' },
  },
];

@Component({
  selector: 'studio-workflow-diagram',
  template:
    '<div #surface class="surface" role="img" aria-label="Workflow diagram. An accessible element list follows."></div>',
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .surface {
      height: var(--workflow-canvas-height, clamp(380px, 56vh, 610px));
      width: 100%;
      overflow: hidden;
      background: radial-gradient(#c0d0da 1px, #f8fbfd 1px) 0 0 / 19px 19px;
      border-block: 1px solid var(--line);
    }
  `,
})
export class WorkflowCanvas {
  readonly diagram = input.required<WorkflowDiagram>();
  readonly selected = input<string | null>(null);
  readonly pick = output<string>();
  private readonly surface = viewChild<ElementRef<HTMLDivElement>>('surface');
  private readonly instance = signal<Core | null>(null);
  private readonly positions = new Map<string, Position>();
  private fitOnResize = true;

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const container = this.surface()?.nativeElement;
      if (!container || typeof CanvasRenderingContext2D === 'undefined') return;
      const graph = cytoscape({
        container,
        style: styles,
        layout: { name: 'preset' },
        minZoom: 0.1,
        maxZoom: 3,
        autounselectify: true,
        boxSelectionEnabled: false,
      });
      graph.on('tap', 'node, edge.explicit', (event) => this.pick.emit(event.target.id()));
      graph.on('dragpan scrollzoom pinchzoom', () => (this.fitOnResize = false));
      graph.on('dragfree', 'node', (event) =>
        this.positions.set(event.target.id(), event.target.position()),
      );
      this.instance.set(graph);
      if (typeof ResizeObserver !== 'undefined') {
        let previous = { width: container.clientWidth, height: container.clientHeight };
        const observer = new ResizeObserver(() => {
          const current = { width: container.clientWidth, height: container.clientHeight };
          if (
            !current.width ||
            !current.height ||
            (previous.width === current.width && previous.height === current.height)
          )
            return;
          graph.resize();
          if (this.fitOnResize) {
            this.fit();
          } else {
            graph.panBy({
              x: (current.width - previous.width) / 2,
              y: (current.height - previous.height) / 2,
            });
          }
          previous = current;
        });
        observer.observe(container);
        destroy.onDestroy(() => observer.disconnect());
      }
    });
    destroy.onDestroy(() => this.instance()?.destroy());
    effect(() => {
      const graph = this.instance();
      const model = this.diagram();
      if (!graph) return;
      const edges = drawingEdges(model);
      const elements: ElementDefinition[] = model.nodes.map((node) => ({
        data: { id: node.key, label: node.name, kind: node.kind },
        classes: node.kind,
      }));
      for (const { id, source, target, label, kind } of edges)
        elements.push({
          data: { id, source, target, label },
          classes: label ? kind + ' conditional' : kind,
        });
      const previousTopology = graph
        .elements()
        .map((item) => item.id())
        .join('|');
      const topology = elements.map(({ data }) => data.id).join('|');
      const sameTopology =
        previousTopology === topology &&
        elements.every(
          ({ data }) =>
            !data.source ||
            (graph.getElementById(data.id!).data('source') === data.source &&
              graph.getElementById(data.id!).data('target') === data.target),
        );
      if (sameTopology) {
        graph.batch(() => {
          for (const { data, classes } of elements) {
            graph
              .getElementById(data.id!)
              .data('label', data['label'])
              .classes(String(classes ?? ''));
          }
        });
      } else {
        graph.batch(() => {
          graph.elements().remove();
          graph.add(elements);
        });
        this.layout(graph, model);
      }
      this.highlight(graph, untracked(this.selected));
    });
    effect(() => {
      const graph = this.instance();
      const selected = this.selected();
      if (graph) this.highlight(graph, selected);
    });
  }

  zoom(factor: number): void {
    const graph = this.instance();
    if (graph) {
      this.fitOnResize = false;
      graph.zoom({
        level: graph.zoom() * factor,
        renderedPosition: { x: graph.width() / 2, y: graph.height() / 2 },
      });
    }
  }

  fit(): void {
    const graph = this.instance();
    this.fitOnResize = true;
    if (!graph?.elements().length) return;
    graph.fit(graph.elements(), 18);
    if (graph.zoom() > 1.4) {
      graph.zoom(1.4);
      graph.center();
    }
  }

  reset(): void {
    this.positions.clear();
    const graph = this.instance();
    if (graph) this.layout(graph, this.diagram());
  }

  private layout(graph: Core, diagram: WorkflowDiagram): void {
    if (!graph.nodes().length) return;
    const automatic = workflowPositions(diagram, drawingEdges(diagram));
    graph.nodes().positions((node) => this.positions.get(node.id()) ?? automatic.get(node.id())!);
    this.fit();
  }

  private highlight(graph: Core, selected: string | null): void {
    graph.elements('.chosen').removeClass('chosen');
    if (selected) graph.getElementById(selected).addClass('chosen');
  }
}
