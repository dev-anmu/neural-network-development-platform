import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { chromium } from 'playwright-core';

const origin = process.env.APP_ORIGIN ?? 'http://127.0.0.1:18426';
const base = process.env.APP_BASE ?? '/';
const epochs = 5;

// Import a small saved network through the same ZIP format as a user project.
async function fixture(backend) {
  const zip = new JSZip();
  const data = Array.from({ length: 128 }, (_, i) => ({ x: i % 4, y: Number(i % 4 > 1) }));
  const layers = [
    { type: 'input', parameters: { shape: '1' } },
    { type: 'dense', parameters: { units: 8, activation: 'relu' } },
    { type: 'output', parameters: { units: 1, activation: 'sigmoid' } },
  ].map((layer, i) => ({ ...layer, id: 'layer' + (i + 1), position: { x: 50 + 220 * i, y: 180 } }));
  zip.file('project.json', JSON.stringify({
    name: 'Training', id: crypto.randomUUID(), lastModified: new Date(), storeLocation: 'In Memory',
  }));
  zip.file('dataset/dataset.json', JSON.stringify({
    fileName: 'binary.csv', data, inputColumns: ['x'], targetColumns: ['y'],
    columns: [
      { name: 'x', type: 'int32', uniqueValues: 4, encoding: 'MinMax', encoder: null },
      { name: 'y', type: 'int32', uniqueValues: 2, encoding: 'No', encoder: null },
    ],
  }));
  zip.file('builder/model.json', JSON.stringify({
    layers, nextLayerId: 4,
    connections: [{ source: 'layer1', destination: 'layer2' }, { source: 'layer2', destination: 'layer3' }],
  }));
  zip.file('training/configuration.json', JSON.stringify({
    epochs, batchSize: 16, optimizer: 'adam', learningRate: 0.002, loss: 'logLoss',
    accuracyPlot: true, lossPlot: true, shuffle: true, earlyStopping: false, saveTraining: true,
    useExistingWeights: false, validationSplit: 0.25, tfBackend: backend,
  }));
  return zip.generateAsync({ type: 'nodebuffer' });
}

async function openProjects(browser, errors) {
  const page = await browser.newPage({ viewport: { width: 1530, height: 900 } });
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(20000);
  // Mirror the gateway's prefix removal without changing the address seen by Angular.
  if (!process.env.APP_ORIGIN && base !== '/') {
    await page.route(origin + '/**', route => {
      const url = route.request().url();
      if (!url.startsWith(origin + base)) return route.abort();
      return route.continue({ url: origin + '/' + url.slice((origin + base).length) });
    });
  }
  await page.goto(origin + base + 'projects', { waitUntil: 'domcontentloaded' });
  assert.equal(await page.evaluate(() => document.baseURI), origin + base);
  return page;
}

async function importProject(page, buffer) {
  await page.locator('app-projects input[type=file]').setInputFiles({
    name: 'training.zip', mimeType: 'application/zip', buffer,
  });
  await page.getByRole('button', { name: /Import project/ }).click();
  await page.locator('#inner-svg-container rect.layer').nth(2).waitFor();
}

test('production browser workflow', { timeout: 180000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const errors = [];

  const csv = await openProjects(browser, errors);
  await csv.getByRole('button', { name: /New project/ }).click();
  await csv.locator('mat-dialog-container input[type=text]').fill('CSV');
  await csv.locator('mat-dialog-container button').filter({ hasText: 'Create Project' }).click();
  await csv.locator('app-dataset input[type=file]').setInputFiles(
    fileURLToPath(new URL('../../data/titanic/titanic.csv', import.meta.url)),
  );
  await csv.locator('button.import-button').click();
  await csv.locator('.dataset-loaded-banner').filter({ hasText: '891' }).waitFor();
  await csv.close();

  for (const backend of (process.env.BACKENDS ?? 'cpu,wasm').split(',')) {
    await t.test(backend, async () => {
      const page = await openProjects(browser, errors);
      const next = () => page.locator('.step-navigation button').last().click();
      await importProject(page, await fixture(backend));
      await page.locator('mat-step-header').first().click();
      await page.locator('mat-select[formcontrolname=target]').filter({ hasText: 'y' }).waitFor();
      await page.locator('mat-button-toggle').filter({ hasText: 'Processed' }).click();
      await page.locator('table.spreadsheet tbody tr').first().waitFor();
      await next();
      await page.locator('#inner-svg-container rect.layer').nth(2).waitFor();
      await next();
      await page.locator('.model-summary-table tbody tr').nth(2).waitFor();
      await page.getByRole('button', { name: /Start Training/ }).click();
      await page.locator('.progress-percentage').filter({ hasText: '100.0%' }).waitFor();
      assert.equal(await page.locator('.epoch-row .stat-value').innerText(), String(epochs));
      assert.equal(await page.locator('.chart-host canvas, .chart-host svg').count(), 2);

      await next();
      await page.locator('button').filter({ hasText: 'Predict' }).click();
      const prediction = await page.locator('.prediction-target-container').innerText();
      assert.doesNotMatch(prediction, /NaN|Infinity/);
      assert.match(prediction, /prediction\s+\d/i);

      await next();
      const download = page.waitForEvent('download');
      await page.locator('button').filter({ hasText: 'Export as ZIP' }).click();
      const buffer = await readFile(await (await download).path());
      const zip = await JSZip.loadAsync(buffer);
      const config = JSON.parse(await zip.file('training/configuration.json').async('string'));
      assert.equal(config.tfBackend, backend);
      const [record] = JSON.parse(await zip.file('evaluations/records.json').async('string'));
      assert.equal(record.trainStats.epoch, epochs);
      for (const metric of ['loss', 'val_loss', 'acc', 'val_acc']) {
        assert.equal(record.history[metric].length, epochs);
        assert.ok(record.history[metric].every(point => Number.isFinite(point.y)));
      }
      await page.close();
      const restored = await openProjects(browser, errors);
      await importProject(restored, buffer);
      await restored.close();
    });
  }
  assert.deepEqual(errors, []);
});
