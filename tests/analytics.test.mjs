import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const source = await fs.readFile(new URL('../assets/analytics.js', import.meta.url), 'utf8');
const measurementId = 'G-RFFDLFHQHZ';
const storageKey = 'robert-kovacs-analytics-consent-v1';
const savedChoice = choice => JSON.stringify({choice, updatedAt: Date.now()});

// Run the actual browser script without loading Google's tag or sending events.
function page({hostname = 'robertkovax.com', consent, blockedStorage = false} = {}) {
  const scripts = [];
  const storage = new Map(consent ? [[storageKey, consent]] : []);
  const cookies = new Map([['_ga', 'old-client-id'], ['_ga_RFFDLFHQHZ', 'old-session'], ['language', 'en']]);
  const elements = new Map(['analytics-consent', 'analytics-settings', 'analytics-accept', 'analytics-reject'].map(id => [id, {
    hidden: true,
    listeners: new Map(),
    addEventListener(event, callback) { this.listeners.set(event, callback); },
    click() { this.listeners.get('click')?.(); },
    focus() { this.focused = true; }
  }]));
  const windowListeners = new Map();
  let reloads = 0;
  const window = {
    location: {hostname, reload() { reloads++; }},
    localStorage: {
      getItem(key) { if (blockedStorage) throw new Error('Storage blocked'); return storage.get(key) || null; },
      setItem(key, value) { if (blockedStorage) throw new Error('Storage blocked'); storage.set(key, value); }
    },
    addEventListener(event, callback) { windowListeners.set(event, callback); }
  };
  const document = {
    currentScript: {dataset: {measurementId, hosts: 'robertkovax.com,www.robertkovax.com'}},
    getElementById(id) { return elements.get(id); },
    createElement() { return {}; },
    head: {appendChild(script) { scripts.push(script); }},
    get cookie() { return [...cookies].map(([name, value]) => name + '=' + value).join('; '); },
    set cookie(value) { if (value.includes('Max-Age=0')) cookies.delete(value.split('=')[0]); }
  };
  vm.runInNewContext(source, {window, document});
  return {
    window, elements, scripts, storage, cookies,
    get reloads() { return reloads; },
    click(id) { elements.get('analytics-' + id).click(); },
    storageChange(value) {
      if (value === null) storage.delete(storageKey);
      else storage.set(storageKey, value);
      windowListeners.get('storage')({key: storageKey});
    },
    commands() { return JSON.parse(JSON.stringify(Array.from(window.dataLayer || [], command => Array.from(command)))); }
  };
}

test('new visitors see the choice without loading or queuing Google Analytics', () => {
  const visitor = page();
  assert.equal(visitor.elements.get('analytics-consent').hidden, false);
  assert.equal(visitor.elements.get('analytics-settings').hidden, false);
  assert.equal(visitor.scripts.length, 0);
  assert.equal(visitor.window.gtag, undefined);
  assert.equal(visitor.window.dataLayer, undefined);
  assert.equal(visitor.window['ga-disable-' + measurementId], true);
  assert.deepEqual([...visitor.cookies], [['language', 'en']]);
});

test('rejection is remembered across pages and sends no data to Google', () => {
  const visitor = page();
  visitor.click('reject');
  assert.equal(visitor.elements.get('analytics-consent').hidden, true);
  assert.equal(JSON.parse(visitor.storage.get(storageKey)).choice, 'rejected');
  assert.equal(visitor.scripts.length, 0);
  const nextPage = page({consent: visitor.storage.get(storageKey)});
  assert.equal(nextPage.elements.get('analytics-consent').hidden, true);
  assert.equal(nextPage.window.gtag, undefined);
  assert.equal(nextPage.scripts.length, 0);
});

test('acceptance loads the existing GA4 destination once with advertising consent denied', () => {
  const visitor = page();
  visitor.click('accept');
  assert.equal(visitor.scripts.length, 1);
  assert.equal(visitor.scripts[0].src, 'https://www.googletagmanager.com/gtag/js?id=' + measurementId);
  assert.equal(visitor.scripts[0].async, true);
  assert.equal(visitor.window['ga-disable-' + measurementId], false);
  const commands = visitor.commands();
  assert.deepEqual(commands[0], ['consent', 'default', {
    analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'
  }]);
  assert.deepEqual(commands[1], ['consent', 'update', {analytics_storage: 'granted'}]);
  assert.deepEqual(commands[3], ['config', measurementId, {
    allow_google_signals: false, allow_ad_personalization_signals: false
  }]);
  visitor.click('settings');
  visitor.click('accept');
  assert.equal(visitor.scripts.length, 1);
  assert.equal(visitor.commands().filter(command => command[0] === 'config').length, 1);
  const nextPage = page({consent: visitor.storage.get(storageKey)});
  assert.equal(nextPage.scripts.length, 1);
  assert.equal(nextPage.elements.get('analytics-consent').hidden, true);
});

test('withdrawing consent disables the tag, removes its cookies, and reloads to stop it', () => {
  const visitor = page({consent: savedChoice('accepted')});
  assert.equal(visitor.cookies.has('_ga'), true);
  visitor.click('settings');
  assert.equal(visitor.elements.get('analytics-consent').hidden, false);
  assert.equal(visitor.elements.get('analytics-reject').focused, true);
  visitor.click('reject');
  assert.equal(visitor.window['ga-disable-' + measurementId], true);
  assert.deepEqual([...visitor.cookies], [['language', 'en']]);
  assert.equal(visitor.reloads, 1);
  assert.equal(JSON.parse(visitor.storage.get(storageKey)).choice, 'rejected');
});

test('expired, malformed, or future preferences require consent again', () => {
  for (const consent of [
    'invalid json',
    JSON.stringify({choice: 'accepted', updatedAt: Date.now() - 181 * 24 * 60 * 60 * 1000}),
    JSON.stringify({choice: 'accepted', updatedAt: Date.now() + 24 * 60 * 60 * 1000})
  ]) {
    const visitor = page({consent});
    assert.equal(visitor.elements.get('analytics-consent').hidden, false);
    assert.equal(visitor.scripts.length, 0);
  }
});

test('local previews and unapproved hostnames never load Google tags after acceptance', () => {
  for (const hostname of ['localhost', '127.0.0.1', '', 'robertkovax.github.io', 'robertkovax.com.example.org']) {
    const visitor = page({hostname});
    visitor.click('accept');
    assert.equal(visitor.scripts.length, 0);
    assert.equal(visitor.window.gtag, undefined);
  }
  assert.equal(page({hostname: 'www.robertkovax.com', consent: savedChoice('accepted')}).scripts.length, 1);
});

test('blocked storage respects the current page choice without assuming consent', () => {
  const visitor = page({blockedStorage: true});
  assert.equal(visitor.scripts.length, 0);
  visitor.click('reject');
  assert.equal(visitor.scripts.length, 0);
  visitor.click('settings');
  visitor.click('accept');
  assert.equal(visitor.scripts.length, 1);
});

test('withdrawing consent in another tab stops tracking in this tab', () => {
  const visitor = page({consent: savedChoice('accepted')});
  visitor.storageChange(savedChoice('rejected'));
  assert.equal(visitor.window['ga-disable-' + measurementId], true);
  assert.equal(visitor.reloads, 1);
  assert.equal(visitor.elements.get('analytics-consent').hidden, true);
});
