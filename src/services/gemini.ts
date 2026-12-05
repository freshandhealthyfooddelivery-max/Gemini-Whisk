export const STATIC_MODEL_COMPANIES: CompanyTierGroup[] = [
  {
    companyId: 'openrouter',
    companyName: 'OpenRouter',
    limitBadge: '50 req/day • 20/min',
    kind: 'Chat & Vision',
    models: [
      { id: 'auto:company:openrouter', label: '✨ Auto (Only OpenRouter)', group: 'chat', costLabel: 'Smart Free' },
      // ...আপনার আগের openrouter মডেলগুলো...
    ],
  },
  {
    companyId: 'ovh',
    companyName: 'OVHcloud AI',
    limitBadge: '~400 req/day • 12/min',
    kind: 'Chat & Vision',
    models: [
      { id: 'auto:company:ovh', label: '✨ Auto (Only OVHcloud)', group: 'chat', costLabel: 'Smart Free' },
      // ...আপনার আগের ovh মডেলগুলো...
    ],
  },
  {
    companyId: 'groq',
    companyName: 'Groq LPU',
    limitBadge: '1,000 req/day • 200K tok/day',
    kind: 'Chat & Vision',
    models: [
      { id: 'auto:company:groq', label: '✨ Auto (Only Groq)', group: 'chat', costLabel: 'Ultra Fast' },
      // ...আপনার আগের groq মডেলগুলো...
    ],
  },
  {
    companyId: 'google',
    companyName: 'Google Gemini',
    limitBadge: '1,500 chat/day • Img Billing',
    kind: 'Chat + Image',
    models: [
      { id: 'auto:company:google:chat', label: '✨ Auto (Only Google Chat)', group: 'chat', costLabel: 'Smart Free' },
      { id: 'auto:company:google:image', label: '✨ Auto (Only Google Image)', group: 'image', costLabel: 'Smart Img', supportsLock: true },
      // ...আপনার আগের google মডেলগুলো...
    ],
  },
  {
    companyId: 'cloudflare',
    companyName: 'Cloudflare Workers AI',
    limitBadge: '10,000 Neurons/day • Private',
    kind: 'Chat + Image',
    models: [
      { id: 'auto:company:cloudflare:image', label: '✨ Auto (Only Cloudflare Image)', group: 'image', costLabel: 'Smart Free', supportsLock: true },
      { id: 'auto:company:cloudflare:chat', label: '✨ Auto (Only Cloudflare Chat)', group: 'chat', costLabel: 'Smart Free' },
      // ...আপনার আগের cloudflare মডেলগুলো...
    ],
  },
  {
    companyId: 'pollinations',
    companyName: 'Pollinations.ai',
    limitBadge: 'Pollen Refill • Private Mode',
    kind: 'Image Studio',
    models: [
      { id: 'auto:company:pollinations', label: '✨ Auto (Only Pollinations)', group: 'image', costLabel: 'Smart Img', supportsLock: true },
      // ...আপনার আগের pollinations মডেলগুলো...
    ],
  },
  {
    companyId: 'horde',
    companyName: 'AI Horde',
    limitBadge: 'Unlimited Free • Queue 10-40s',
    kind: 'Image Studio',
    models: [
      { id: 'auto:company:horde', label: '✨ Auto (Only AI Horde)', group: 'image', costLabel: '0 Cost Free' },
      // ...আপনার আগের horde মডেলগুলো...
    ],
  },
];
export function getModelDisplayLabel(id: string): string {
  if (id === 'auto') return 'Auto (All Companies)';
  for (const company of getModelCompanies()) {
    const found = company.models.find((m) => m.id === id);
    if (found) return `${company.companyName} • ${found.label}`;
  }
  return id;
}
try {
    res = await fetch(RESOLVED_API_ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, payload: fullPayload }),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new Error('Request timed out (>60s) or network dropped. Try Auto or a faster model.');
}
