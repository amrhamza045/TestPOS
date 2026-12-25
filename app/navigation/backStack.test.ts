import { peekBackEntry, popBackEntry, pushBackEntry, resetBackStack } from './backStack';

describe('backStack', () => {
  beforeEach(() => {
    resetBackStack();
  });

  it('pops directly back to the exact previous screen even after revisiting a tab', () => {
    // Sale -> Settings
    pushBackEntry({ tab: 'Sale' });
    pushBackEntry({ tab: 'More', screen: 'Settings' });

    // User switches to Sale tab, then opens Reports from side menu
    pushBackEntry({ tab: 'Sale' });
    pushBackEntry({ tab: 'More', screen: 'Reports' });

    // Back from Reports must return to Sale (not Settings)
    expect(popBackEntry()).toEqual({ tab: 'Sale' });
    expect(peekBackEntry()).toEqual({ tab: 'Sale' });
  });

  it('skips consecutive duplicate entries and pops nested More screens in order', () => {
    pushBackEntry({ tab: 'Sale' });
    pushBackEntry({ tab: 'Sale' });
    pushBackEntry({ tab: 'More', screen: 'Settings' });
    pushBackEntry({ tab: 'More', screen: 'Users' });

    expect(popBackEntry()).toEqual({ tab: 'More', screen: 'Settings' });
    expect(popBackEntry()).toEqual({ tab: 'Sale' });
    expect(popBackEntry()).toBeUndefined();
  });
});
