import { describe, it, expect } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { VisualSystemExplorer } from './explorer';
import { PlanningStore } from '../../core/planning/planning-store';
import { inspectModel } from '../../core/model/model-import';
import { buildSemanticIndex } from '../../core/model/semantic-index';
import cytoscape from 'cytoscape';
import { highlight, stylesheet, nodeText } from './system-canvas';
import { directed, type Connection } from '../../core/visual-system/projection';

function fixture() {
  return cytoscape({
    headless: true,
    styleEnabled: true,
    style: stylesheet,
    layout: { name: 'preset' },
    elements: [
      ...['scope', 'a', 'b', 'crossing'].map((id, i) => ({
        data: { id, label: id, color: '#123456' },
        classes: i === 0 ? 'root' : '',
        position: { x: i === 3 ? 300 : i * 200, y: 0 },
      })),
      { data: { id: 'ref', source: 'a', target: 'b', label: 'Reference' }, classes: 'directed' },
      { data: { id: 'group', source: 'scope', target: 'a', label: 'Member' }, classes: 'group' },
    ],
  });
}
describe('Explorer canvas focus and connectors', () => {
  it('uses the proposal name while keeping the full id outside the drawing label', () => {
    const id = 'CMP-11111111-2222-4333-8444-555555555555';
    const name = 'LogToExternalApi';
    const row = { category: 'Integration', proposal: true, id, name };
    expect(nodeText(row)).toBe(name);
    expect(nodeText({ ...row, name: '  ' })).toBe('Unnamed component');
    expect(row.id).toBe(id);
    expect(nodeText({ ...row, name: 'A\nlong name' })).toBe('A long name');
  });
  it('limits proposal text to the node interior and keeps both proposal markers on selection', () => {
    const cy = fixture();
    const label = 'VeryLongComponentNameWithoutWordBoundaries'.repeat(3);
    const node = cy.$('#a').addClass('proposal').data('label', label);
    expect(node.style('text-wrap')).toBe('ellipsis');
    expect(parseFloat(node.style('text-max-width'))).toBeLessThan(node.width());
    const ref = cy.$('#ref').addClass('proposal');
    expect(ref.style('text-wrap')).toBe('wrap');
    expect(ref.style('line-style')).toBe('dashed');
    highlight(cy, 'ref');
    expect(ref.style('source-arrow-shape')).toBe('square');
    expect(ref.style('target-arrow-shape')).toBe('triangle');
    expect(cy.nodes('.selected').length).toBe(2);
    cy.destroy();
  });
  it('anchors circles only to the two connected nodes across a crossing', () => {
    const cy = fixture();
    cy.add({
      data: { id: 'walk', source: 'a', target: 'b', label: 'Mixed path' },
      classes: 'computed',
    });
    for (const id of ['group', 'walk']) {
      const edge = cy.getElementById(id);
      const endpoints = [edge.source().id(), edge.target().id()].sort();
      const crossing = cy.$('#crossing');
      const from = edge.source().position();
      const to = edge.target().position();
      crossing.position({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
      for (const focus of ['', ...endpoints, id]) {
        highlight(cy, focus);
        for (const side of ['source', 'target']) {
          expect(edge.style(side + '-arrow-shape')).toBe('circle');
          expect(edge.style(side + '-arrow-fill')).toBe('filled');
          expect(edge.style(side + '-arrow-color')).toBe(edge.style('line-color'));
        }
      }
      expect(
        cy
          .nodes('.selected')
          .map((node) => node.id())
          .sort(),
      ).toEqual(endpoints);
      expect(crossing.connectedEdges().length).toBe(0);
    }
    cy.destroy();
  });
  it('restores the parent filter, query, explicit choice and camera after drilling down', () => {
    const source = JSON.stringify({
      behaviourModel: { workflows: [{ id: 'WF-002' }, { id: 'WF-002-A' }] },
    });
    const loaded = inspectModel(
      { name: 'synthetic.json', size: source.length, lastModified: 0 },
      source,
    );
    if (!('model' in loaded)) throw Error('Synthetic explorer fixture');
    const index = buildSemanticIndex(loaded.model);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: PlanningStore,
          useValue: {
            models: { model: () => loaded.model, revision: () => 4 },
            projects: { project: () => undefined },
            index: () => index,
          },
        },
      ],
    });
    const explorer = TestBed.createComponent(VisualSystemExplorer).componentInstance;
    explorer.setLens({ query: 'WF-002', exactId: true, incoming: false });
    expect(explorer.state().selection).toBe('');
    const match = explorer.scope().shown[0]!;
    explorer.pick(match.key);
    explorer.camera({ zoom: 1.75, pan: { x: 51, y: -3 } });
    const parent = structuredClone(explorer.state());
    explorer.drill(match.key);
    expect(explorer.lens().query).toBe('');
    explorer.back(0);
    expect(explorer.state()).toEqual(parent);
    explorer.reset();
    expect(explorer.state().selection).toBe('');
    expect(explorer.lens().exactId).toBe(false);
  });
  it('leaves the scope and disconnected matches readable until explicit selection', () => {
    const cy = fixture();
    highlight(cy, 'a');
    expect(cy.$('#crossing').hasClass('muted')).toBe(true);
    expect(cy.$('#ref').hasClass('from')).toBe(true);
    highlight(cy, 'b');
    expect(cy.$('#ref').hasClass('into')).toBe(true);
    highlight(cy, '');
    expect(cy.$('.muted, .selected, .into, .from').length).toBe(0);
    expect(cy.$('.root').id()).toBe('scope');
    cy.destroy();
  });
  it('marks only actual endpoints and synchronizes both marker colors on selection', () => {
    const cy = fixture();
    const edge = cy.$('#ref');
    for (const id of ['', 'a', 'b', 'ref']) {
      highlight(cy, id);
      expect(edge.style('source-arrow-shape')).toBe('square');
      expect(edge.style('target-arrow-shape')).toBe('triangle');
      for (const side of ['source', 'target'])
        expect(edge.style(side + '-arrow-color')).toBe(edge.style('line-color'));
    }
    expect(
      cy
        .nodes('.selected')
        .map((n) => n.id())
        .sort(),
    ).toEqual(['a', 'b']);
    expect(cy.$('#crossing').connectedEdges().length).toBe(0);
    cy.destroy();
  });
  it('keeps visual grouping and mixed dependency walks undirected', () => {
    const cy = fixture();
    const link: Connection = {
      key: 'g',
      source: 'scope',
      target: 'a',
      type: 'Visual grouping',
      status: 'Projection',
      detail: '',
      path: '',
      label: 'Member',
    };
    expect(directed(link)).toBe(false);
    expect(directed({ ...link, type: 'Computed dependency', undirected: true })).toBe(false);
    expect(directed({ ...link, type: 'Semantic reference' })).toBe(true);
    for (const side of ['source', 'target'])
      expect(cy.$('#group').style(side + '-arrow-shape')).toBe('circle');
    highlight(cy, 'a');
    expect(cy.$('#group').classes()).toEqual(['group']);
    expect(cy.$('#group').style('label')).toBe('');
    cy.destroy();
  });
});
