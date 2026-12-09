import { describe, expect, it } from 'vitest';
import { TOGGLE_TOOLBAR } from '../src/messages';
import { toggleInTab, type ToggleApi } from '../src/toggle';

/** Records calls; `fail` names the steps that throw, the way Chrome rejects them. */
function fakeApi(fail: Array<keyof ToggleApi> = []) {
  const calls: string[] = [];
  const step = (name: keyof ToggleApi) => async () => {
    calls.push(name);
    if (fail.includes(name)) throw new Error(`${name} failed`);
  };
  const api: ToggleApi = {
    send: async (_tab, message) => {
      calls.push(`send:${message.type}`);
      if (fail.includes('send')) throw new Error('Could not establish connection. Receiving end does not exist.');
    },
    markOpenOnBoot: step('markOpenOnBoot'),
    injectScript: step('injectScript'),
    markUnavailable: step('markUnavailable'),
  };
  return { api, calls };
}

describe('toolbar icon and shortcut (#15)', () => {
  it('just opens or closes the toolbar where the tools are already running', async () => {
    const { api, calls } = fakeApi();
    expect(await toggleInTab(api, 1)).toBe('toggled');
    expect(calls).toEqual([`send:${TOGGLE_TOOLBAR}`]);
  });

  it('loads the tools into this tab only, asking them to open, when they are not there yet', async () => {
    const { api, calls } = fakeApi(['send']);
    expect(await toggleInTab(api, 7)).toBe('loaded');
    // The open-on-boot flag must be set before the script runs, or the toolbar would stay shut.
    expect(calls).toEqual([`send:${TOGGLE_TOOLBAR}`, 'markOpenOnBoot', 'injectScript']);
  });

  it('says the tools cannot run on pages Chrome protects', async () => {
    const { api, calls } = fakeApi(['send', 'markOpenOnBoot']);
    expect(await toggleInTab(api, 7)).toBe('unavailable');
    expect(calls).toEqual([`send:${TOGGLE_TOOLBAR}`, 'markOpenOnBoot', 'markUnavailable']);
  });

  it('does not throw if the tab closes while saying so', async () => {
    const { api } = fakeApi(['send', 'injectScript', 'markUnavailable']);
    await expect(toggleInTab(api, 7)).resolves.toBe('unavailable');
  });
});
