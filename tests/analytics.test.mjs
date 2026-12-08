import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const source = await fs.readFile(new URL('../assets/analytics.js', import.meta.url), 'utf8');
const measurementId = 'G-RFFDLFHQHZ';

function page({hostname = 'robertkovax.com', id = measurementId, hosts = 'robertkovax.com,www.robertkovax.com'} = {}) {
  const scripts = [];
  const window = {location: {hostname}};
  Object.defineProperty(window, 'localStorage', {get() { throw new Error('Analytics must not manage browser storage'); }});
  const document = {
    currentScript: {dataset: {measurementId: id, hosts}},
    getElementById(id) { return scripts.find(script => script.id === id) || null; },
    createElement() { return {}; },
    head: {appendChild(script) { scripts.push(script); }}
  };
  Object.defineProperty(document, 'cookie', {get() { throw new Error('The loader must not read cookies'); }, set() { throw new Error('The loader must not write cookies'); }});
  const context = vm.createContext({window, document});
  const run = () => vm.runInContext(source, context);
  run();
  return {
    window, scripts, run,
    commands() { return JSON.parse(JSON.stringify(Array.from(window.dataLayer || [], command => Array.from(command)))); }
  };
}

test('GA4 starts automatically on both production hosts with advertising disabled', () => {
  for (const hostname of ['robertkovax.com', 'www.robertkovax.com']) {
    const visitor = page({hostname});
    assert.equal(visitor.scripts.length, 1);
    assert.equal(visitor.scripts[0].src, 'https://www.googletagmanager.com/gtag/js?id=' + measurementId);
    assert.equal(visitor.scripts[0].async, true);
    const commands = visitor.commands();
    assert.deepEqual(commands[0], ['consent', 'default', {
      ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'
    }]);
    assert.equal(commands[1][0], 'js');
    assert.deepEqual(commands[2], ['config', measurementId, {
      allow_google_signals: false, allow_ad_personalization_signals: false
    }]);
    assert.equal(commands.length, 3);
  }
});

test('local previews and unapproved hostnames do not load or queue Google Analytics', () => {
  for (const hostname of ['localhost', '127.0.0.1', '', 'robertkovax.github.io', 'robertkovax.com.example.org']) {
    const visitor = page({hostname});
    assert.equal(visitor.scripts.length, 0);
    assert.equal(visitor.window.gtag, undefined);
    assert.equal(visitor.window.dataLayer, undefined);
  }
});

test('repeated initialization does not duplicate the Google tag or its pageview configuration', () => {
  const visitor = page();
  visitor.run();
  assert.equal(visitor.scripts.length, 1);
  assert.equal(visitor.commands().filter(command => command[0] === 'config').length, 1);
});

test('missing or malformed configuration never sends data', () => {
  for (const config of [{id: ''}, {id: 'G-<script>'}, {hosts: ''}]) {
    const visitor = page(config);
    assert.equal(visitor.scripts.length, 0);
    assert.equal(visitor.window.gtag, undefined);
  }
});
