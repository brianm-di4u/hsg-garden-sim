// Wave 1 Batch W1-B05 regression tests: W3-S5-02 (visibilitychange/pagehide audio suspend, auto-pause, and capture-phase gesture unlock).
import { garden, click } from './helpers.mjs';

async function waitAudioState(page, want) {
  await page.waitForFunction((w) => window.__game.getState().audioState === w, want, { timeout: 5000 });
}

async function setDocHidden(page, hidden) {
  await page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

export const tests = [
  {
    name: 'W3-S5-02: first pointerdown outside buttons unlocks WebAudio on title',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      let s = await t.state();
      t.equal(s.scene, 'title', 'starts on title');
      t.equal(s.audioState, 'uninitialized', 'AudioContext uninitialized before user gesture');

      // Tap/click open background space on Title outside any [data-act] button.
      await t.page.mouse.click(8, 8);
      await waitAudioState(t.page, 'running');
      s = await t.state();
      t.equal(s.audioState, 'running', 'capture-phase document pointerdown unlocks AudioContext');
    },
  },
  {
    name: 'W3-S5-02: visibilitychange and pagehide suspend audio, clear inputs, auto-pause play, and preserve manual pause and mute',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.page.mouse.click(8, 8);
      await waitAudioState(t.page, 'running');

      // Resume active gameplay and simulate held key + touch pad input.
      await t.game('resume');
      await t.page.keyboard.down('ArrowRight');
      await t.page.evaluate(() => {
        window.__gwApp.pad.x = 1;
        window.__gwApp.pad.y = -1;
        const knob = document.querySelector('#pad .knob');
        if (knob) knob.style.transform = 'translate(20px, -10px)';
      });

      // 1) Tab becomes hidden: audio suspends, held keys & touch pad clear, gameplay auto-pauses.
      await setDocHidden(t.page, true);
      await waitAudioState(t.page, 'suspended');
      let s = await t.state();
      const inputState = await t.page.evaluate(() => ({
        held: window.__gwApp.held.size,
        padX: window.__gwApp.pad.x,
        padY: window.__gwApp.pad.y,
        knob: document.querySelector('#pad .knob')?.style.transform || '',
      }));
      t.equal(s.audioState, 'suspended', 'AudioContext suspends on visibilitychange hidden');
      t.equal(s.paused, true, 'active gameplay auto-pauses on visibilitychange hidden');
      t.equal(s.modal, 'pause', 'pause overlay opens on auto-pause');
      t.equal(inputState.held, 0, 'held keys cleared on hidden');
      t.equal(inputState.padX, 0, 'touch pad X cleared on hidden');
      t.equal(inputState.padY, 0, 'touch pad Y cleared on hidden');
      t.equal(inputState.knob, '', 'touch knob transform reset on hidden');

      // 2) Tab returns visible: audio resumes while pause overlay stays up until player resumes.
      await setDocHidden(t.page, false);
      await waitAudioState(t.page, 'running');
      s = await t.state();
      t.equal(s.audioState, 'running', 'AudioContext resumes when tab returns visible (unmuted)');
      t.equal(s.paused, true, 'auto-pause remains paused until player dismisses pause menu');
      t.equal(s.modal, 'pause', 'pause menu stays open on visible');

      // Clicking Resume dismisses pause and resumes gameplay cleanly.
      await click(t, 'close');
      s = await t.state();
      t.equal(s.modal, null, 'Resume closes pause overlay');
      t.equal(s.paused, false, 'Resume clears auto-pause so gameplay continues');

      // 3) Manual pause (window.__game.pause) is NOT overridden by visibilitychange.
      await t.game('pause');
      await setDocHidden(t.page, true);
      await waitAudioState(t.page, 'suspended');
      await setDocHidden(t.page, false);
      await waitAudioState(t.page, 'running');
      s = await t.state();
      t.equal(s.paused, true, 'manual pause preserved across visibilitychange');
      t.equal(s.modal, null, 'manual pause does not open pause modal');

      // 4) Muted audio does NOT resume AudioContext when returning visible.
      await t.game('scene', 'settings');
      await click(t, 'mute', 'on');
      await t.game('act', 'closeAll');
      await setDocHidden(t.page, true);
      await waitAudioState(t.page, 'suspended');
      await setDocHidden(t.page, false);
      await t.waitFrames(2);
      t.equal((await t.state()).audioState, 'suspended', 'muted AudioContext stays suspended on visible');

      // Unmute and test pagehide during active gameplay.
      await t.game('scene', 'settings');
      await click(t, 'mute', 'off');
      await t.game('act', 'closeAll');
      await waitAudioState(t.page, 'running');
      await t.game('resume');
      await t.page.evaluate(() => {
        window.__gwApp.held.add('KeyD');
        window.__gwApp.pad.x = 1;
        window.dispatchEvent(new Event('pagehide'));
      });
      await waitAudioState(t.page, 'suspended');
      s = await t.state();
      const afterPageHide = await t.page.evaluate(() => ({
        held: window.__gwApp.held.size,
        padX: window.__gwApp.pad.x,
      }));
      t.equal(s.audioState, 'suspended', 'AudioContext suspends on pagehide');
      t.equal(s.paused, true, 'active gameplay auto-pauses on pagehide');
      t.equal(s.modal, 'pause', 'pause overlay opens on pagehide');
      t.equal(afterPageHide.held, 0, 'held keys cleared on pagehide');
      t.equal(afterPageHide.padX, 0, 'touch pad cleared on pagehide');
    },
  },
];
