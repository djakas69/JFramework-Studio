import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import cytoscape, { type Core, type StylesheetJson, type ElementDefinition } from 'cytoscape';
import type { ScopeGraph } from '../../core/visual-system/slice';
import { directed, type Vertex } from '../../core/visual-system/projection';

export interface Camera {
  zoom: number;
  pan: { x: number; y: number };
}
function stroke(color: string) {
  return { 'line-color': color, 'source-arrow-color': color, 'target-arrow-color': color };
}

export const stylesheet: StylesheetJson = [
  {
    selector: 'node',
    style: {
      shape: 'round-rectangle',
      width: 178,
      height: 74,
      'background-color': 'white',
      'border-color': 'data(color)',
      'border-width': 2,
      'font-size': 12,
      'font-family': 'system-ui, sans-serif',
      'font-weight': 600,
      'text-wrap': 'wrap',
      'text-max-width': '162px',
      'text-valign': 'center',
      color: '#173a52',
      label: 'data(label)',
    },
  },
  { selector: 'node.portal', style: { 'border-style': 'dashed', 'background-color': '#f1f6fc' } },
  { selector: 'node.root', style: { 'border-width': 4, 'background-color': '#e0f3f5' } },
  { selector: 'node.issue', style: { 'background-color': '#fff3d8', 'border-style': 'dashed' } },
  {
    selector: 'edge',
    style: {
      'curve-style': 'bezier',
      'control-point-step-size': 54,
      'source-endpoint': 'outside-to-node',
      'target-endpoint': 'outside-to-node',
      'source-arrow-shape': 'circle',
      'target-arrow-shape': 'circle',
      'source-arrow-fill': 'filled',
      'target-arrow-fill': 'filled',
      ...stroke('#59768d'),
      width: 2,
      label: 'data(label)',
      'font-size': 10,
      'text-background-color': '#ffffff',
      'text-background-opacity': 0.97,
      'text-background-padding': '4px',
      color: '#304b60',
      'text-rotation': 'autorotate',
      'overlay-padding': 8,
    },
  },
  {
    selector: 'edge.directed',
    style: {
      'source-arrow-shape': 'square',
      'target-arrow-shape': 'triangle',
    },
  },
  {
    selector: 'edge.group',
    style: { 'line-style': 'dotted', label: '', width: 2.5, ...stroke('#899ea9') },
  },
  {
    selector: 'edge.computed',
    style: { 'line-style': 'dashed', ...stroke('#8857ab') },
  },
  {
    selector: 'edge.nesting',
    style: {
      ...stroke('#63818e'),
    },
  },
  {
    selector: 'edge.flow',
    style: { ...stroke('#127968'), width: 3 },
  },
  {
    selector: 'node.proposal',
    style: {
      width: 194,
      'font-size': 13,
      'font-weight': 'bold',
      'text-wrap': 'ellipsis',
      'text-max-width': '170px',
      'background-color': '#fff3df',
      'border-color': '#b96c12',
      'border-width': 3,
      'border-style': 'dashed',
    },
  },
  {
    selector: 'edge.proposal',
    style: {
      'font-size': 11,
      'text-wrap': 'wrap',
      'text-max-width': '100px',
      'text-background-padding': '3px',
      'line-style': 'dashed',
      width: 3,
      ...stroke('#b26507'),
      'font-weight': 'bold',
    },
  },
  { selector: '.muted', style: { opacity: 0.38 } },
  {
    selector: 'edge.into',
    style: { ...stroke('#b36612'), width: 4 },
  },
  {
    selector: 'edge.from',
    style: { ...stroke('#1863b2'), width: 4 },
  },
  {
    selector: 'node.selected',
    style: { 'border-width': 5, 'border-color': '#076561', 'background-color': '#ccf4ef' },
  },
  {
    selector: 'edge.selected',
    style: {
      ...stroke('#112b4b'),
      label: 'data(label)',
      width: 5,
      'font-weight': 'bold',
    },
  },
];
export function nodeText(v: Pick<Vertex, 'name' | 'id' | 'proposal' | 'category'>) {
  if (v.proposal) return v.name.trim().replace(/\s+/gu, ' ') || 'Unnamed component';
  const name = v.name || v.category;
  return v.id.slice(0, 27) + '\n' + (name.length > 39 ? name.slice(0, 37) + '…' : name);
}
const colors: Record<Vertex['authority'], string> = {
  'Source fact': '#3e6e9a',
  'Approved target': '#008271',
  'Proposed or unresolved': '#b27916',
  'Other declaration': '#758396',
};
@Component({
  selector: 'studio-system-canvas',
  template:
    '<div #surface class="surface" role="img" aria-label="Interactive declaration graph. Use the lists below for keyboard selection."></div>',
  styles: [
    ':host,.surface{display:block;width:100%;height:100%;min-width:0}.surface{overflow:hidden;background:radial-gradient(#c0d0df 1px,transparent 1px) #f7fafc;background-size:18px 18px}',
  ],
})
export class SystemCanvas {
  readonly graph = input.required<ScopeGraph>();
  readonly selection = input.required<string>();
  readonly initial = input<Camera>();
  readonly pick = output<string>();
  readonly camera = output<Camera>();
  readonly zoomLevel = signal(1);
  private readonly engine = signal<Core | null>(null);
  private readonly surface = viewChild.required<ElementRef<HTMLDivElement>>('surface');
  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof CanvasRenderingContext2D === 'undefined') return;
      const container = this.surface().nativeElement;
      const graph = cytoscape({
        container,
        style: stylesheet,
        autoungrabify: true,
        autounselectify: true,
        boxSelectionEnabled: false,
        minZoom: 0.07,
        maxZoom: 3,
        layout: { name: 'preset' },
      });
      graph.on('tap', 'node, edge', (event) => this.pick.emit(event.target.id()));
      // Compensate for fit-to-view scaling without changing endpoint geometry.
      graph.on('zoom', () => scaleMarkers(graph));
      graph.on('pan zoom', () => {
        this.zoomLevel.set(graph.zoom());
        this.camera.emit({ zoom: graph.zoom(), pan: { ...graph.pan() } });
      });
      this.engine.set(graph);
      let width = container.clientWidth,
        height = container.clientHeight;
      const observer = new ResizeObserver(() => {
        // Keep the viewport while switching modes with a hidden canvas.
        if (!container.clientWidth || !container.clientHeight) return;
        if (container.clientWidth === width && container.clientHeight === height) return;
        width = container.clientWidth;
        height = container.clientHeight;
        graph.resize();
        this.fit();
      });
      observer.observe(container);
      destroy.onDestroy(() => {
        observer.disconnect();
        graph.destroy();
      });
    });
    effect(() => {
      const cy = this.engine(),
        view = this.graph();
      if (!cy) return;
      const initial = untracked(this.initial);
      const rows: ElementDefinition[] = view.nodes.map((n) => ({
        data: { id: n.key, label: nodeText(n), color: colors[n.authority] },
        classes: [
          n.proposal ? 'proposal' : '',
          n.group ? 'portal' : '',
          n === view.focus ? 'root' : '',
          n.diagnostic ? 'issue' : '',
        ].join(' '),
      }));
      for (const edge of view.links)
        rows.push({
          data: {
            id: edge.key,
            source: edge.source,
            target: edge.target,
            label: edge.label.slice(0, 24),
          },
          classes:
            (directed(edge) ? 'directed ' : '') +
            (edge.type === 'Proposed relationship'
              ? 'proposal'
              : edge.type === 'Visual grouping'
                ? 'group'
                : edge.type === 'Containment'
                  ? 'nesting'
                  : edge.type === 'Workflow transition'
                    ? 'flow'
                    : edge.type === 'Semantic reference'
                      ? ''
                      : 'computed'),
        });
      cy.batch(() => {
        cy.elements().remove();
        cy.add(rows);
      });
      this.layout();
      scaleMarkers(cy);
      if (initial) cy.viewport(initial);
      highlight(cy, untracked(this.selection));
    });
    effect(() => {
      const cy = this.engine();
      const selected = this.selection();
      if (cy) highlight(cy, selected);
    });
  }
  zoom(factor: number) {
    const cy = this.engine();
    if (cy)
      cy.zoom({
        level: cy.zoom() * factor,
        renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
      });
  }
  fit() {
    const cy = this.engine();
    if (cy) cy.fit(cy.elements(), 28);
  }
  layout() {
    const cy = this.engine();
    if (!cy) return;
    const { nodes, focus } = this.graph();
    const group = !focus.element;
    // Leave room for the two-line predicate in the proposal overlay only.
    const overlay = nodes.some((v) => v.proposal);
    const spacing = overlay ? 340 : 224,
      pitch = overlay ? 174 : 143;
    const cols = Math.ceil(Math.sqrt((nodes.length - 1) * 0.66)) || 1;
    const step = overlay ? 168 : 139;
    const columns = [0, 0, 0];
    cy.nodes().forEach((n) => {
      const i = n.data('id') === focus.key ? -1 : nodes.findIndex((v) => v.key === n.id()) - 1;
      if (group) {
        n.position(
          i < 0
            ? { x: ((cols - 1) * spacing) / 2, y: 0 }
            : { x: (i % cols) * spacing, y: (overlay ? 170 : 146) + Math.floor(i / cols) * pitch },
        );
        return;
      }
      const col = i < 0 ? 1 : n.edgesTo(cy.getElementById(focus.key)).length ? 0 : 2;
      n.position({ x: col * 332, y: columns[col]!++ * step });
    });
    if (!group)
      cy.getElementById(focus.key).position({
        x: 332,
        y: (Math.max(...columns) - 1) * (overlay ? step / 2 : 69),
      });
    this.fit();
  }
}

export function highlight(cy: Core, id: string) {
  cy.batch(() => {
    cy.elements().removeClass('muted selected into from');
    if (!id) return;
    const selected = cy.getElementById(id);
    if (!selected.length) return;
    cy.elements().not('.root').addClass('muted');
    selected.removeClass('muted').addClass('selected');
    if (selected.isNode()) {
      selected
        .connectedEdges()
        .removeClass('muted')
        .forEach((e) => {
          if (e.hasClass('directed')) e.addClass(e.source().id() === id ? 'from' : 'into');
          e.connectedNodes().removeClass('muted');
        });
    } else
      cy.edges()
        .filter((edge) => edge.id() === id)
        .connectedNodes()
        .removeClass('muted')
        .addClass('selected');
  });
}

function scaleMarkers(graph: Core) {
  const zoom = graph.zoom();
  const scale = Math.min(4, Math.max(0.65, 1.3 / zoom));
  graph.edges('.directed').style('arrow-scale', scale);
  graph
    .edges()
    .not('.directed')
    .style('arrow-scale', scale * 0.75);
}
