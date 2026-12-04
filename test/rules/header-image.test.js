import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import remarkLint from 'remark-lint';
import lint from '../_lint.js';
import headerImageRule from '../../rules/header-image.js';

describe('rules › header-image', () => {
	const config = {
		plugins: [
			remarkLint,
			headerImageRule,
		],
	};

	it('header-image - success (svg after markdown heading)', async () => {
		const messages = await lint({config, filename: 'test/fixtures/header-image/success-md-h1-img-svg.md'});
		assert.deepEqual(messages, []);
	});

	it('header-image - success (@2x after html heading)', async () => {
		const messages = await lint({config, filename: 'test/fixtures/header-image/success-2x.md'});
		assert.deepEqual(messages, []);
	});

	it('header-image - success (2x pixel dimensions)', async () => {
		const messages = await lint({config, filename: 'test/fixtures/header-image/success-hidpi-dims.md'});
		assert.deepEqual(messages, []);
	});

	it('header-image - success (badge only)', async () => {
		const messages = await lint({config, filename: 'test/fixtures/header-image/success-badge-only.md'});
		assert.deepEqual(messages, []);
	});

	it('header-image - success (image not next to heading)', async () => {
		const messages = await lint({config, filename: 'test/fixtures/header-image/not-immediate.md'});
		assert.deepEqual(messages, []);
	});

	it('header-image - error (raster image in same html block as h1)', async () => {
		const messages = await lint({config, filename: 'test/fixtures/header-image/error-png.md'});
		assert.deepEqual(messages, [
			{
				line: 1,
				ruleId: 'awesome-header-image',
				message: 'Header image must be SVG or high-DPI (e.g. @2x, or 2× pixel dimensions)',
			},
		]);
	});

	it('header-image - error (raster image after html heading)', async () => {
		const messages = await lint({config, filename: 'test/fixtures/header-image/error-png-after.md'});
		assert.deepEqual(messages, [
			{
				line: 1,
				ruleId: 'awesome-header-image',
				message: 'Header image must be SVG or high-DPI (e.g. @2x, or 2× pixel dimensions)',
			},
		]);
	});

	it('header-image - error (markdown image after heading)', async () => {
		const messages = await lint({config, filename: 'test/fixtures/header-image/error-md-image.md'});
		assert.deepEqual(messages, [
			{
				line: 1,
				ruleId: 'awesome-header-image',
				message: 'Header image must be SVG or high-DPI (e.g. @2x, or 2× pixel dimensions)',
			},
		]);
	});

	it('header-image - error (raster logo at top without heading)', async () => {
		const messages = await lint({config, filename: 'test/fixtures/header-image/error-logo-top.md'});
		assert.deepEqual(messages, [
			{
				line: 1,
				ruleId: 'awesome-header-image',
				message: 'Header image must be SVG or high-DPI (e.g. @2x, or 2× pixel dimensions)',
			},
		]);
	});

	it('header-image - success (svg logo at top without heading)', async () => {
		const messages = await lint({config, filename: 'test/fixtures/header-image/success-logo-top-svg.md'});
		assert.deepEqual(messages, []);
	});
});
