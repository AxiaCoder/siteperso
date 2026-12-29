import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const dist = new URL('../dist/', import.meta.url);
const files = readdirSync(dist, { recursive: true }).map((file) => file.replaceAll('\\', '/'));
const read = (file) => readFileSync(new URL(file, dist), 'utf8');
const pages = files.filter((file) => file.endsWith('.html'));
const stylesheets = files.filter((file) => file.endsWith('.css'));

/** Returns the URLs that are not served by the site itself; `data:` counts as foreign. */
const foreign = (urls) => urls.filter((url) => !/^(\/(?!\/)|\.|#)/.test(url));

test('every path is served with a policy limited to the site itself', () => {
  const everyPath = read('_headers').match(/^\/\*\r?\n((?:[ \t]+.*(?:\r?\n|$))+)/m)?.[1] ?? '';
  const policy = everyPath.match(/Content-Security-Policy: (.+)/)?.[1].trim();
  assert.ok(policy, 'no Content-Security-Policy on /*');

  const directives = Object.fromEntries(
    policy.split(';').map((directive) => directive.trim().split(/\s+(.*)/)),
  );
  assert.equal(directives['default-src'], "'none'");
  for (const name of ['script-src', 'style-src', 'font-src', 'img-src']) {
    assert.equal(directives[name], "'self'", name);
  }
  for (const name of ['base-uri', 'form-action', 'frame-ancestors']) {
    assert.equal(directives[name], "'none'", name);
  }
});

test('the build produces pages and stylesheets to check', () => {
  assert.ok(pages.length > 0 && stylesheets.length > 0);
});

test('the site ships its own 404 page', () => {
  assert.ok(pages.includes('404.html'), 'no 404.html in dist/');
});

for (const page of pages) {
  test(`${page} contains nothing the policy blocks`, () => {
    const html = read(page);
    const tags = html.match(/<[a-z](?:"[^"]*"|'[^']*'|[^'">])*>/gi) ?? [];
    const loaders = tags.filter((tag) =>
      /^<(script|img|source|iframe|video|audio|embed|object)\b/i.test(tag) ||
      /^<link\b.*\brel="?(stylesheet|icon|apple-touch-icon|preload|modulepreload)\b/i.test(tag));

    assert.deepEqual(tags.filter((tag) => /^<script\b(?!.*\ssrc=)/is.test(tag)), [], 'inline script');
    assert.deepEqual(tags.filter((tag) => /^<style\b/i.test(tag)), [], 'inline <style>');
    assert.deepEqual(tags.filter((tag) => /\s(style|on[a-z]+)=/i.test(tag.replace(/="[^"]*"/g, '='))), [], 'inline attribute');
    assert.deepEqual(
      foreign(loaders.flatMap((tag) => [...tag.matchAll(/\s(?:src|href|data)="([^"]*)"/g)].map((match) => match[1]))),
      [],
      'resource from another origin',
    );
  });
}

for (const stylesheet of stylesheets) {
  test(`${stylesheet} loads only files of the site`, () => {
    const urls = [...read(stylesheet).matchAll(/(?:url\(|@import\s+)["']?([^"')\s]+)/g)].map((match) => match[1]);
    assert.deepEqual(foreign(urls.filter((url) => url !== 'url(')), []);
  });
}
