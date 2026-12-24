import React from 'react';
import { renderUi, hasText, pressByText, fireEvent, act } from '../../../tests/testUtils';
import { PromotionEditorModal } from './PromotionEditorModal';
import type { Promotion } from '../domain/promotions';

const existing: Promotion = {
  id: 'p-1',
  name: 'Winter tees',
  kind: 'second_piece',
  scope: { category: 'Tees' },
  percentOff: 50,
  stackable: true,
  allowManualDiscount: true,
  priority: 100,
  active: true,
};

function fakeService(initial: Promotion[] = [existing]) {
  let rows = [...initial];
  return {
    list: jest.fn(async () => rows),
    save: jest.fn(async (input: Omit<Promotion, 'id'> & { id?: string }) => {
      const saved = { ...input, id: input.id ?? 'new-1' } as Promotion;
      rows = [...rows.filter(r => r.id !== saved.id), saved];
      return saved;
    }),
    setActive: jest.fn(async (id: string, active: boolean) => {
      rows = rows.map(r => (r.id === id ? { ...r, active } : r));
    }),
  };
}

const type = async (tree: Awaited<ReturnType<typeof renderUi>>, label: string, text: string) => {
  await act(async () => {
    fireEvent.changeText(tree.getByLabelText(label), text);
  });
};

describe('PromotionEditorModal', () => {
  it('lists promotions and switches one off', async () => {
    const service = fakeService();
    const tree = await renderUi(<PromotionEditorModal visible onClose={jest.fn()} service={service} />);
    await act(async () => {});

    expect(hasText(tree, 'Winter tees')).toBe(true);
    await pressByText(tree, 'pricing.promotions.on');

    expect(service.setActive).toHaveBeenCalledWith('p-1', false);
  });

  it('creates a season sale from the form and saves it', async () => {
    const service = fakeService([]);
    const onClose = jest.fn();
    const tree = await renderUi(<PromotionEditorModal visible onClose={onClose} service={service} />);
    await act(async () => {});
    await pressByText(tree, 'pricing.promotions.new');

    await type(tree, 'pricing.promotions.name', 'SS27 shirts');
    await pressByText(tree, 'pricing.promotions.kind.season_sale');
    await type(tree, 'pricing.promotions.percentOff', '30');
    await type(tree, 'pricing.promotions.scopeLabel pricing.promotions.scope.category', 'Shirts');
    await pressByText(tree, 'pricing.promotions.save');

    expect(service.save).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'SS27 shirts',
        kind: 'season_sale',
        percentOff: 30,
        scope: { category: 'Shirts' },
        active: true,
      })
    );
    expect(service.save.mock.calls[0][0]).not.toHaveProperty('id');
  });

  it('shows the reason and keeps the form open when a promotion is incomplete', async () => {
    const service = fakeService([]);
    const tree = await renderUi(<PromotionEditorModal visible onClose={jest.fn()} service={service} />);
    await act(async () => {});
    await pressByText(tree, 'pricing.promotions.new');
    await type(tree, 'pricing.promotions.name', 'No scope');
    await type(tree, 'pricing.promotions.percentOff', '20');
    await pressByText(tree, 'pricing.promotions.save');

    expect(service.save).not.toHaveBeenCalled();
    expect(hasText(tree, 'pricing.promotions.errors.scope')).toBe(true);
    expect(hasText(tree, 'pricing.promotions.save')).toBe(true);
  });

  it('edits an existing promotion in place, keeping its id', async () => {
    const service = fakeService();
    const tree = await renderUi(<PromotionEditorModal visible onClose={jest.fn()} service={service} />);
    await act(async () => {});
    await pressByText(tree, 'pricing.promotions.edit');
    await type(tree, 'pricing.promotions.percentOff', '40');
    await pressByText(tree, 'pricing.promotions.save');

    expect(service.save).toHaveBeenCalledWith(expect.objectContaining({ id: 'p-1', percentOff: 40, kind: 'second_piece' }));
  });
});
