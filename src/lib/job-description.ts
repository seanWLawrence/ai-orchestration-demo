import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { jobDescriptionInputSchema, type JobDescriptionInput, type RoleSummary } from './validation';
import { createRoleSummaryFallback, summarizeRoleFromJobDescription } from './role-extraction';

const DEFAULT_FETCH_TIMEOUT_MS = 10_000;
const MAX_RESPONSE_BYTES = 1_000_000;
const MAX_TEXT_CHARS = 120_000;

export type JobDescriptionFetchResult = {
  sourceUrl: string;
  title: string | null;
  rawHtml: string;
  rawText: string;
  characterCount: number;
  truncated: boolean;
  source: 'fetched' | 'provided';
};

export type JobDescriptionIngestionResult = {
  fetch: JobDescriptionFetchResult;
  summary: RoleSummary;
  warnings: string[];
};

function parseIpv4(address: string): number | null {
  const parts = address.split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return null;
  }

  return ((parts[0] ?? 0) << 24) + ((parts[1] ?? 0) << 16) + ((parts[2] ?? 0) << 8) + (parts[3] ?? 0);
}

function isPrivateIpv4(address: string): boolean {
  const parsed = parseIpv4(address);
  if (parsed === null) return false;

  const ranges: Array<[number, number]> = [
    [parseIpv4('10.0.0.0')!, parseIpv4('10.255.255.255')!],
    [parseIpv4('127.0.0.0')!, parseIpv4('127.255.255.255')!],
    [parseIpv4('169.254.0.0')!, parseIpv4('169.254.255.255')!],
    [parseIpv4('172.16.0.0')!, parseIpv4('172.31.255.255')!],
    [parseIpv4('192.168.0.0')!, parseIpv4('192.168.255.255')!],
    [parseIpv4('100.64.0.0')!, parseIpv4('100.127.255.255')!],
    [parseIpv4('224.0.0.0')!, parseIpv4('239.255.255.255')!],
  ];

  return ranges.some(([start, end]) => parsed >= start && parsed <= end);
}

function isPrivateIpv6(address: string): boolean {
  const normalized = address.toLowerCase();
  return (
    normalized === '::1' ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    normalized.startsWith('fe8') ||
    normalized.startsWith('fe9') ||
    normalized.startsWith('fea') ||
    normalized.startsWith('feb') ||
    normalized.startsWith('::ffff:127.')
  );
}

function isPrivateAddress(address: string): boolean {
  return isIP(address) === 4 ? isPrivateIpv4(address) : isPrivateIpv6(address);
}

async function assertSafeHttpUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Only http and https URLs are supported.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
    throw new Error('Localhost URLs are not allowed.');
  }

  if (isIP(hostname)) {
    if (isPrivateAddress(hostname)) {
      throw new Error('Private network URLs are not allowed.');
    }
    return parsed;
  }

  const resolvedAddresses = await lookup(hostname, { all: true, verbatim: true });
  if (resolvedAddresses.some((entry) => isPrivateAddress(entry.address))) {
    throw new Error('Private network URLs are not allowed.');
  }

  return parsed;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function htmlToPlainText(html: string): string {
  const withoutNoise = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<(p|div|li|h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  return decodeHtmlEntities(withoutNoise).replace(/\u00a0/g, ' ');
}

async function readLimitedResponseText(response: Response, maxBytes: number): Promise<{ text: string; truncated: boolean }> {
  if (!response.body) {
    const text = await response.text();
    return { text: text.slice(0, maxBytes), truncated: text.length > maxBytes };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let chunks = '';
  let truncated = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      const nextTotal = totalBytes + value.byteLength;
      if (nextTotal > maxBytes) {
        const sliceSize = Math.max(0, maxBytes - totalBytes);
        if (sliceSize > 0) {
          chunks += decoder.decode(value.slice(0, sliceSize), { stream: true });
        }
        truncated = true;
        break;
      }
      totalBytes = nextTotal;
      chunks += decoder.decode(value, { stream: true });
    }
    chunks += decoder.decode();
  } finally {
    reader.releaseLock();
  }

  return { text: chunks, truncated };
}

function extractTitleFromHtml(html: string): string | null {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch?.[1]) {
    const title = decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, ' ').trim();
    if (title) return title;
  }

  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1Match?.[1]) {
    const h1 = decodeHtmlEntities(h1Match[1]).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (h1) return h1;
  }

  return null;
}

async function fetchAndNormalizeJobDescription(parsed: JobDescriptionInput): Promise<JobDescriptionFetchResult> {
  const validated = jobDescriptionInputSchema.parse(parsed);

  if (validated.rawText?.trim()) {
    const rawText = validated.rawText.trim();
    return {
      sourceUrl: validated.url,
      title: extractTitleFromHtml(rawText),
      rawHtml: '',
      rawText,
      characterCount: rawText.length,
      truncated: rawText.length >= MAX_TEXT_CHARS,
      source: 'provided',
    };
  }

  const url = await assertSafeHttpUrl(validated.url);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(new Error('Request timed out.')), DEFAULT_FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: 'manual',
      headers: {
        'user-agent': 'Mozilla/5.0 (Hermes Interview Coach Demo)',
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    });

    if (response.status >= 300 && response.status < 400) {
      throw new Error('Redirects are not allowed when fetching job descriptions.');
    }

    if (!response.ok) {
      throw new Error(`Failed to fetch job description: ${response.status} ${response.statusText}`);
    }

    const contentType = response.headers.get('content-type') ?? '';
    const { text: rawHtml, truncated } = await readLimitedResponseText(response, MAX_RESPONSE_BYTES);
    const rawText = (contentType.includes('text/html') || contentType.includes('xml')
      ? htmlToPlainText(rawHtml)
      : rawHtml)
      .replace(/\s+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, MAX_TEXT_CHARS);

    return {
      sourceUrl: url.toString(),
      title: extractTitleFromHtml(rawHtml),
      rawHtml,
      rawText,
      characterCount: rawText.length,
      truncated: truncated || rawText.length >= MAX_TEXT_CHARS,
      source: 'fetched',
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function fetchAndSummarizeJobDescription(input: JobDescriptionInput): Promise<{ fetch: JobDescriptionFetchResult; summary: RoleSummary }> {
  const fetchResult = await fetchAndNormalizeJobDescription(input);
  const summary = fetchResult.rawText.trim()
    ? summarizeRoleFromJobDescription({
        sourceUrl: fetchResult.sourceUrl,
        rawText: fetchResult.rawText,
      })
    : createRoleSummaryFallback(fetchResult.sourceUrl);

  return { fetch: fetchResult, summary };
}

export async function fetchAndSummarizeJobDescriptionSafely(
  input: JobDescriptionInput,
): Promise<JobDescriptionIngestionResult> {
  const warnings: string[] = [];

  try {
    return {
      ...(await fetchAndSummarizeJobDescription(input)),
      warnings,
    };
  } catch (error) {
    warnings.push(error instanceof Error ? error.message : 'Unknown ingestion error.');
    const validated = jobDescriptionInputSchema.parse(input);
    const summary = createRoleSummaryFallback(validated.url);
    return {
      fetch: {
        sourceUrl: validated.url,
        title: null,
        rawHtml: '',
        rawText: '',
        characterCount: 0,
        truncated: false,
        source: 'provided',
      },
      summary,
      warnings,
    };
  }
}
