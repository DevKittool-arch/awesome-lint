import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import {lintRule} from 'unified-lint-rule';
import {visit} from 'unist-util-visit';

const BADGE_URL_ALLOW_LIST = new Set([
	'https://awesome.re/badge.svg',
	'https://awesome.re/badge-flat.svg',
	'https://awesome.re/badge-flat2.svg',
]);

const isProbablyBadge = url => {
	if (!url || typeof url !== 'string') {
		return false;
	}

	if (BADGE_URL_ALLOW_LIST.has(url)) {
		return true;
	}

	// Common badge hosts.
	return url.includes('shields.io') || url.includes('badge.svg') || url.includes('/badge');
};

const isSvg = url => url.toLowerCase().split('?')[0].endsWith('.svg');

const isHiDpiFilename = url => {
	const clean = url.toLowerCase().split('?')[0];
	return clean.includes('@2x') || clean.includes('2x.');
};

function readImageDimensions(filePath) {
	const buffer = fs.readFileSync(filePath);

	// PNG
	if (buffer.length >= 24 && buffer.toString('ascii', 1, 4) === 'PNG') {
		return {
			width: buffer.readUInt32BE(16),
			height: buffer.readUInt32BE(20),
		};
	}

	// JPEG
	if (buffer.length >= 4 && buffer[0] === 0xFF && buffer[1] === 0xD8) {
		let offset = 2;
		while (offset < buffer.length) {
			if (buffer[offset] !== 0xFF) {
				offset++;
				continue;
			}

			const marker = buffer[offset + 1];
			offset += 2;

			// Standalone markers
			if (marker === 0xD9 || marker === 0xDA) {
				break;
			}

			const size = buffer.readUInt16BE(offset);
			if (size < 2) {
				break;
			}

			// SOF0, SOF2
			if (marker === 0xC0 || marker === 0xC2) {
				const height = buffer.readUInt16BE(offset + 3);
				const width = buffer.readUInt16BE(offset + 5);
				return {width, height};
			}

			offset += size;
		}
	}

	return undefined;
}

function validateHeaderImage({url, width, height, cwd}) {
	if (isProbablyBadge(url)) {
		return {ok: true};
	}

	if (isSvg(url)) {
		return {ok: true};
	}

	if (isHiDpiFilename(url)) {
		return {ok: true};
	}

	// Best-effort: if local file and HTML specifies display width/height, ensure 2x.
	if (typeof width === 'number' && typeof height === 'number') {
		const localPath = url.startsWith('http') ? undefined : path.resolve(cwd, url);
		if (localPath && fs.existsSync(localPath)) {
			const dims = readImageDimensions(localPath);
			if (dims && dims.width >= width * 2 && dims.height >= height * 2) {
				return {ok: true};
			}
		}
	}

	return {ok: false};
}

const parseSize = value => {
	if (typeof value !== 'string') {
		return undefined;
	}

	const size = Number.parseFloat(value);
	return Number.isFinite(size) ? size : undefined;
};

const htmlAttribute = (tag, name) => {
	const match = new RegExp(`${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
	return match ? (match[1] ?? match[2] ?? match[3]) : undefined;
};

// Extract <img> tags from a raw HTML string (attributes may span lines).
function imagesInHtml(html) {
	const images = [];
	for (const match of html.matchAll(/<img(?:\s[^>]*)?>/gi)) {
		const tag = match[0];
		images.push({
			url: htmlAttribute(tag, 'src'),
			width: parseSize(htmlAttribute(tag, 'width')),
			height: parseSize(htmlAttribute(tag, 'height')),
		});
	}

	return images;
}

// Collect markdown image nodes (including images nested in links) and inline HTML <img> tags.
function collectNodeImages(node, images) {
	visit(node, 'image', child => {
		images.push({url: child.url});
	});

	visit(node, 'html', child => {
		images.push(...imagesInHtml(child.value));
	});
}

// Find the header image of the list, in document order:
// - <img> tags in the raw HTML blocks at the very top of the document
//   (covers `<h1>…</h1>` + `<img …>` layouts and logo-only headers), and
// - images inside the first markdown H1 plus the top-level node
//   immediately following it (the common `# Title` + `<img …>` pattern).
// Only the first non-badge image is returned: it is "the" header image;
// later images in the same block (e.g. sponsor logos) are not header images.
function findHeaderImage(ast) {
	const {children} = ast;
	if (!Array.isArray(children)) {
		return undefined;
	}

	const images = [];

	let index = 0;
	while (index < children.length && children[index].type === 'html') {
		images.push(...imagesInHtml(children[index].value));
		index++;
	}

	const headingIndex = children.findIndex(node => node.type === 'heading' && node.depth === 1);
	if (headingIndex !== -1) {
		collectNodeImages(children[headingIndex], images);

		const next = children[headingIndex + 1];
		if (next) {
			if (next.type === 'html') {
				images.push(...imagesInHtml(next.value));
			} else if (next.type === 'paragraph') {
				collectNodeImages(next, images);
			}
		}
	}

	return images.find(({url}) => url && !isProbablyBadge(url));
}

const headerImageRule = lintRule('remark-lint:awesome-header-image', (ast, file) => {
	const headerImage = findHeaderImage(ast);
	if (!headerImage) {
		return;
	}

	const cwd = path.dirname(file.path ?? process.cwd());
	const result = validateHeaderImage({...headerImage, cwd});
	if (!result.ok) {
		file.message('Header image must be SVG or high-DPI (e.g. @2x, or 2× pixel dimensions)', ast);
	}
});

export default headerImageRule;
