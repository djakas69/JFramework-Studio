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
import cytoscape, { type Core, type ElementDefinition, type StylesheetJson } from 'cytoscape';
import type { ModelElement } from '../../core/model/element-index';
import { readableStatus } from '../../core/model/model-presentation';
import type { focusDependencies } from './dependency-graph-data';

const style: StylesheetJson = [
  {
    selector: 'node',
    style: {
      shape: 'round-rectangle',
      width: 168,
      height: 77,
      label: 'data(label)',
      'background-color': '#f8fafc',
      'border-color': 'data(color)',
      'border-width': 3,
      color: '#142a42',
      'font-size': 11,
      'font-family': 'system-ui, sans-serif',
      'text-valign': 'center',
      'text-halign': 'center',
      'text-wrap': 'wrap',
      'text-max-width': '157px',
    },
  },
  { selector: 'node.historical', style: { 'border-style': 'dashed' } },
  { selector: 'node.focus', style: { 'border-width': 5, 'background-color': '#e5f5f2' } },
  {
    selector: 'node.diagnostic',
    style: {
      shape: 'round-diamond',
      height: 90,
      'border-style': 'dashed',
      'background-color': '#fff6e2',
    },
  },
  {
    selector: 'edge',
    style: {
      width: 2,
      'curve-style': 'bezier',
      'control-point-step-size': 56,
      'target-arrow-shape': 'triangle',
      'line-color': '#5f788c',
      'target-arrow-color': '#5f788c',
      label: 'data(label)',
      'font-size': 10,
      'text-background-color': '#fff',
      'text-background-opacity': 0.96,
      'text-background-padding': '3px',
      color: '#29475d',
    },
  },
  {
    selector: 'edge.diagnostic',
    style: {
      'line-style': 'dashed',
      'line-color': '#a26715',
      'target-arrow-color': '#a26715',
    },
  },
  { selector: 'node.impact-direct', style: { 'background-color': '#e2f1ff' } },
  { selector: 'node.impact-indirect', style: { 'background-color': '#f0eafa' } },
  { selector: 'node.impact-integrity', style: { 'border-color': '#a13252', 'border-width': 5 } },
  {
    selector: 'edge.impact-integrity',
    style: { 'line-color': '#a13252', 'target-arrow-color': '#a13252', width: 3 },
  },
  { selector: 'node.chosen', style: { 'background-color': '#c5eee5', 'border-color': '#00756b' } },
  {
    selector: 'edge.chosen',
    style: {
      width: 4,
      'line-color': '#00756b',
      'target-arrow-color': '#00756b',
      'font-weight': 'bold',
    },
  },
];

export const graphNodeId = (offset: number) => 'node-' + offset;
export const graphDiagnosticId = (edge: string) => 'diagnostic-' + edge;

function short(text: string): string {
  return text.length > 33 ? text.slice(0, 30) + '…' : text;
}

function nodeLabel(element: ModelElement): string {
  return [
    element.identifier,
    element.name,
    element.category,
    element.status && readableStatus(element.status.value),
  ]
    .filter((text): text is string => !!text)
    .map(short)
    .join('\n');
}

@Component({
  selector: 'studio-dependency-canvas',
  template: '<div #surface class="surface" aria-label="Interactive directed graph"></div>',
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .surface {
      height: clamp(340px, 58vh, 650px);
      width: 100%;
      overflow: hidden;
      background: #f7fafc;
      background-image: radial-gradient(#bacbd6 1px, transparent 1px);
      background-size: 18px 18px;
    }
  `,
})
export class DependencyCanvas {
  readonly graph = input.required<ReturnType<typeof focusDependencies>>();
  readonly focus = input.required<number>();
  readonly colors = input.required<ReadonlyMap<string, string>>();
  readonly selected = input<string | null>(null);
  readonly annotations = input<ReadonlyMap<string, string>>(new Map());
  readonly pick = output<string>();
  private readonly surface = viewChild<ElementRef<HTMLDivElement>>('surface');
  private readonly instance = signal<Core | null>(null);

  constructor() {
    afterNextRender(() => {
      const container = this.surface()?.nativeElement;
      if (!container || typeof CanvasRenderingContext2D === 'undefined') return;
      const graph = cytoscape({
        container,
        style,
        minZoom: 0.08,
        maxZoom: 3,
        autoungrabify: true,
        autounselectify: true,
        boxSelectionEnabled: false,
        layout: { name: 'preset' },
      });
      graph.on('tap', 'node, edge', (event) => this.pick.emit(event.target.data('selection')));
      this.instance.set(graph);
    });
    inject(DestroyRef).onDestroy(() => this.instance()?.destroy());

    effect(
      () => {
        const instance = this.instance();
        if (!instance) return;
        const graph = this.graph();
        const colors = this.colors();
        const focus = this.focus();
        const annotations = this.annotations();
        const elements: ElementDefinition[] = graph.nodes.map((element) => ({
          data: {
            id: graphNodeId(element.identityOffset),
            selection: graphNodeId(element.identityOffset),
            label: nodeLabel(element),
            color: colors.get(element.category) ?? '#5f788c',
          },
          classes: [
            element.context,
            element.identityOffset === focus ? 'focus' : '',
            annotations.get(graphNodeId(element.identityOffset)) ?? '',
          ].join(' '),
        }));
        for (const edge of graph.edges) {
          const target = edge.target
            ? graphNodeId(edge.target.identityOffset)
            : graphDiagnosticId(edge.id);
          if (!edge.target)
            elements.push({
              data: {
                id: target,
                selection: edge.id,
                label:
                  readableStatus(edge.reference.resolution) +
                  '\n' +
                  short(edge.reference.identifier ?? ''),
                color: '#a26715',
              },
              classes: 'diagnostic',
            });
          elements.push({
            data: {
              id: edge.id,
              selection: edge.id,
              source: graphNodeId(edge.source.identityOffset),
              target,
              label: short(edge.reference.property),
            },
            classes: [edge.target ? '' : 'diagnostic', annotations.get(edge.id) ?? ''].join(' '),
          });
        }
        instance.batch(() => {
          instance.elements().remove();
          instance.add(elements);
        });
        // Reapply selection after replacing renderer elements.
        this.highlight(instance, untracked(this.selected));
        this.layout(instance, focus);
      },
      { debugName: 'renderDependencies' },
    );

    effect(() => {
      const instance = this.instance();
      const selected = this.selected();
      if (instance) this.highlight(instance, selected);
    });
  }

  zoom(factor: number): void {
    const graph = this.instance();
    if (graph)
      graph.zoom({
        level: graph.zoom() * factor,
        renderedPosition: { x: graph.width() / 2, y: graph.height() / 2 },
      });
  }

  fit(): void {
    const graph = this.instance();
    if (graph) graph.fit(graph.elements(), 30);
  }

  reset(): void {
    const graph = this.instance();
    if (graph) this.layout(graph, this.focus());
  }

  private highlight(graph: Core, selected: string | null): void {
    graph.batch(() => {
      graph.elements('.chosen').removeClass('chosen');
      if (selected) graph.getElementById(selected).addClass('chosen');
    });
  }

  private layout(graph: Core, focus: number): void {
    const roots = graph
      .nodes()
      .roots()
      .map((node) => node.id());
    graph
      .layout({
        name: 'breadthfirst',
        directed: true,
        roots: roots.length ? roots : [graphNodeId(focus)],
        spacingFactor: 1.65,
        padding: 30,
        animate: false,
      })
      .run();
  }
}
