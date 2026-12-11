import { getPublicApiUrl } from './public-api-url';

describe('getPublicApiUrl', () => {
  const prev = { ...process.env };

  afterEach(() => {
    process.env = { ...prev };
  });

  it('uses TRADEAI_PUBLIC_API_URL when set', () => {
    process.env.TRADEAI_PUBLIC_API_URL = 'https://api.example.com/';
    process.env.TRADEAI_API_URL = 'http://127.0.0.1:4000';
    expect(getPublicApiUrl()).toBe('https://api.example.com');
  });

  it('derives public host from request when internal is loopback', () => {
    process.env.TRADEAI_API_URL = 'http://127.0.0.1:4000';
    delete process.env.TRADEAI_PUBLIC_API_URL;
    const req = new Request('http://ignored', {
      headers: { host: '13.204.64.121:3000', 'x-forwarded-proto': 'http' },
    });
    expect(getPublicApiUrl(req)).toBe('http://13.204.64.121:4000');
  });

  it('returns internal URL when not loopback', () => {
    process.env.TRADEAI_API_URL = 'https://api.example.com';
    expect(getPublicApiUrl()).toBe('https://api.example.com');
  });

  it('treats localhost:3000 Host header as loopback and returns internal API', () => {
    process.env.TRADEAI_API_URL = 'http://127.0.0.1:4000';
    delete process.env.TRADEAI_PUBLIC_API_URL;
    const req = new Request('http://ignored', {
      headers: { host: 'localhost:3000' },
    });
    expect(getPublicApiUrl(req)).toBe('http://127.0.0.1:4000');
  });

  it('builds a valid public API URL from forwarded host (no quadruple slash)', () => {
    process.env.TRADEAI_API_URL = 'http://127.0.0.1:4000';
    delete process.env.TRADEAI_PUBLIC_API_URL;
    const req = new Request('http://ignored', {
      headers: { host: '13.204.64.121:3000', 'x-forwarded-proto': 'http' },
    });
    expect(getPublicApiUrl(req)).toBe('http://13.204.64.121:4000');
  });
});