export const STATIC_MODEL_COMPANIES: CompanyTierGroup[] = [
  {
    companyId: 'google',
    companyName: 'Google Gemini',
    limitBadge: '1,500 chat/day • Img Billing',
    kind: 'Chat + Image',
    models: [
      { id: 'auto:google:chat', label: '✨ Gemini Chat (Auto Free)', group: 'chat', costLabel: 'Auto' },
      { id: 'auto:google:image', label: '✨ Gemini Image (Auto)', group: 'image', costLabel: 'Auto', supportsLock: true },
      { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Chat)', group: 'chat', costLabel: '~1K tok/msg' },
      { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Coding)', group: 'chat', costLabel: '~1.5K tok/msg' },
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', group: 'chat', costLabel: '~800 tok/msg' },
      { id: 'gemini-nano-banana-2.1', label: 'Nano Banana 2.1 (Img)', group: 'image', costLabel: '$0.034/img', supportsLock: true },
      { id: 'gemini-3-pro-image', label: 'Nano Banana Pro (Img)', group: 'image', costLabel: '$0.134/img', supportsLock: true },
      { id: 'imagen-4.0-generate-001', label: 'Imagen 4 (Img)', group: 'image', costLabel: '$0.04/img' },
    ],
  },
  {
    companyId: 'cloudflare',
    companyName: 'Cloudflare Workers AI',
    limitBadge: '10,000 Neurons/day • Private',
    kind: 'Chat + Image',
    models: [
      { id: 'auto:cloudflare:image', label: '✨ Cloudflare Image (Auto)', group: 'image', costLabel: 'Auto', supportsLock: true },
      { id: 'auto:cloudflare:chat', label: '✨ Cloudflare Chat (Auto)', group: 'chat', costLabel: 'Auto' },
      { id: '@cf/black-forest-labs/flux-1-schnell', label: 'FLUX.1 Schnell (Fast)', group: 'image', costLabel: '~58 N (~170/day)' },
      { id: '@cf/black-forest-labs/flux-2-klein-4b', label: 'FLUX.2 Klein 4B', group: 'image', costLabel: '~150 N • +Lock', supportsLock: true },
      { id: '@cf/leonardo/phoenix-1.0', label: 'Leonardo Phoenix 1.0', group: 'image', costLabel: '~250 N' },
      { id: '@cf/black-forest-labs/flux-2-klein-9b', label: 'FLUX.2 Klein 9B', group: 'image', costLabel: '~450 N • +Lock', supportsLock: true },
      { id: '@cf/black-forest-labs/flux-2-dev', label: 'FLUX.2 Dev Pro (Ultra)', group: 'image', costLabel: '~3,000 N • +Lock', supportsLock: true },
      { id: '@cf/leonardo/lucid-origin', label: 'Leonardo Lucid Origin', group: 'image', costLabel: '~5,820 N' },
      { id: '@cf/google/gemma-4-26b-a4b-it', label: 'Gemma 4 26B (Chat)', group: 'chat', costLabel: '~15 N/msg' },
    ],
  },
  {
    companyId: 'pollinations',
    companyName: 'Pollinations.ai',
    limitBadge: 'Pollen Refill • Private Mode',
    kind: 'Image Studio',
    models: [
      { id: 'auto:pollinations:image', label: '✨ Pollinations (Auto)', group: 'image', costLabel: 'Auto', supportsLock: true },
      { id: 'pollinations:flux', label: 'FLUX Schnell', group: 'image', costLabel: '~0.002 Pollen' },
      { id: 'pollinations:zimage', label: 'Z-Image Turbo', group: 'image', costLabel: '~0.004 Pollen' },
      { id: 'pollinations:klein', label: 'FLUX.2 Klein', group: 'image', costLabel: '~0.01 Pollen • +Lock', supportsLock: true },
      { id: 'pollinations:seedream', label: 'Seedream Photo', group: 'image', costLabel: '~0.03 Pollen • +Lock', supportsLock: true },
      { id: 'pollinations:kontext', label: 'FLUX.1 Kontext', group: 'image', costLabel: '~0.03 Pollen • +Lock', supportsLock: true },
      { id: 'pollinations:gptimage', label: 'GPT Image', group: 'image', costLabel: '~0.04 Pollen • +Lock', supportsLock: true },
      { id: 'pollinations:nanobanana', label: 'Nano Banana', group: 'image', costLabel: '~0.04 Pollen • +Lock', supportsLock: true },
    ],
  },
  {
    companyId: 'groq',
    companyName: 'Groq LPU',
    limitBadge: '1,000 req/day • 200K tok/day',
    kind: 'Chat & Vision',
    models: [
      { id: 'auto:groq:chat', label: '✨ Groq LPU (Auto Fast)', group: 'chat', costLabel: 'Auto' },
      { id: 'groq:openai/gpt-oss-120b', label: 'GPT-OSS 120B (500 tok/s)', group: 'chat', costLabel: '~1.5K tok/msg' },
      { id: 'groq:qwen/qwen3.8-27b', label: 'Qwen 3.8 27B (Vision)', group: 'chat', costLabel: '~1.5K tok/msg' },
      { id: 'groq:openai/gpt-oss-20b', label: 'GPT-OSS 20B (1,000 tok/s)', group: 'chat', costLabel: '~1K tok/msg' },
      { id: 'groq:openai/gpt-oss-safeguard-20b', label: 'GPT-OSS Safeguard 20B', group: 'chat', costLabel: '~1K tok/msg' },
    ],
  },
  {
    companyId: 'openrouter',
    companyName: 'OpenRouter',
    limitBadge: '50 req/day • 20/min',
    kind: 'Chat & Vision',
    models: [
      { id: 'auto:openrouter:chat', label: '✨ OpenRouter (Auto Free)', group: 'chat', costLabel: 'Auto' },
      { id: 'openrouter:openrouter/free', label: 'OpenRouter Auto Free', group: 'chat', costLabel: '1 req / ~2K tok' },
      { id: 'openrouter:google/gemma-4-31b-it:free', label: 'Gemma 4 31B (Free)', group: 'chat', costLabel: '1 req' },
      { id: 'openrouter:nvidia/nemotron-3-super:free', label: 'Nemotron 3 Super (Free)', group: 'chat', costLabel: '1 req' },
      { id: 'openrouter:qwen/qwen3-coder:free', label: 'Qwen 3 Coder (Free)', group: 'chat', costLabel: '1 req' },
    ],
  },
  {
    companyId: 'ovh',
    companyName: 'OVHcloud AI',
    limitBadge: '~400 req/day • 12/min',
    kind: 'Chat & Vision',
    models: [
      { id: 'auto:ovh:chat', label: '✨ OVHcloud (Auto Free)', group: 'chat', costLabel: 'Auto' },
      { id: 'ovh:Meta-Llama-3_3-70B-Instruct', label: 'Llama 3.3 70B Instruct', group: 'chat', costLabel: '1 req • Free' },
      { id: 'ovh:Qwen2.5-VL-72B-Instruct', label: 'Qwen 2.5 VL 72B (Vision)', group: 'chat', costLabel: '1 req • Free' },
      { id: 'ovh:Qwen2.5-Coder-32B-Instruct', label: 'Qwen 2.5 Coder 32B', group: 'chat', costLabel: '1 req • Free' },
      { id: 'ovh:DeepSeek-R1-Distill-Llama-70B', label: 'DeepSeek R1 Llama 70B', group: 'chat', costLabel: '1 req • Free' },
    ],
  },
  {
    companyId: 'horde',
    companyName: 'AI Horde',
    limitBadge: 'Unlimited Free • Queue 10-40s',
    kind: 'Image Studio',
    models: [
      { id: 'auto:horde:image', label: '✨ AI Horde (Auto Queue)', group: 'image', costLabel: 'Auto' },
      { id: 'horde:FLUX.1-Schnell fp8', label: 'FLUX.1 Schnell fp8', group: 'image', costLabel: '0 Cost • Free' },
      { id: 'horde:Juggernaut XL', label: 'Juggernaut XL (Real)', group: 'image', costLabel: '0 Cost • Free' },
      { id: "horde:ICBINP - I Can't Believe It's Not Photography", label: 'ICBINP Photoreal', group: 'image', costLabel: '0 Cost • Free' },
      { id: 'horde:AlbedoBase XL (SDXL)', label: 'AlbedoBase XL', group: 'image', costLabel: '0 Cost • Free' },
    ],
  },
];

export function getModelCompanies(): CompanyTierGroup[] {
  const customApis = getCustomApis().filter((a) => a.enabled);
  if (customApis.length === 0) return STATIC_MODEL_COMPANIES;

  const hasCustomChat = customApis.some((a) => a.kind === 'text');
  const hasCustomImg = customApis.some((a) => a.kind === 'image');

  const customModels = [
    ...(hasCustomChat ? [{ id: 'auto:custom:chat', label: '✨ Custom Chat (Auto)', group: 'chat' as const, costLabel: 'Auto' }] : []),
    ...(hasCustomImg ? [{ id: 'auto:custom:image', label: '✨ Custom Image (Auto)', group: 'image' as const, costLabel: 'Auto' }] : []),
    ...customApis.map((api) => ({
      id: `custom:${api.kind}:${api.id}`,
      label: `${api.name} (${api.modelId})`,
      group: api.kind === 'image' ? ('image' as const) : ('chat' as const),
      costLabel: api.dailyLimitLabel || 'Custom Key',
    })),
  ];

  const customGroup: CompanyTierGroup = {
    companyId: 'custom',
    companyName: 'Custom Plug-in APIs',
    limitBadge: `${customApis.length} Active`,
    kind: 'Custom API',
    models: customModels,
  };

  return [...STATIC_MODEL_COMPANIES, customGroup];
}

export function isImageModelId(id: string): boolean {
  if (id.endsWith(':image') || id.startsWith('custom:image:')) return true;
  return STATIC_MODEL_COMPANIES.some((c) => c.models.some((m) => m.id === id && m.group === 'image'));
}

export function getModelDisplayLabel(id: string): string {
  if (id === 'auto') return 'Auto (All Companies)';
  for (const company of getModelCompanies()) {
    const found = company.models.find((m) => m.id === id);
    if (found) return `${company.companyName} • ${found.label}`;
  }
  return id;
}

export const CHAT_MODELS = [
  { id: 'auto', label: '✨ Global Auto (All Companies)' },
  ...STATIC_MODEL_COMPANIES.flatMap((c) =>
    c.models
      .filter((m) => m.group === 'chat')
      .map((m) => ({ id: m.id, label: `${c.companyName} • ${m.label} (${m.costLabel})` }))
  ),
];

export const IMAGE_MODELS = [
  { id: 'auto', label: '✨ Global Auto (All Companies)' },
  ...STATIC_MODEL_COMPANIES.flatMap((c) =>
    c.models
      .filter((m) => m.group === 'image')
      .map((m) => ({ id: m.id, label: `${c.companyName} • ${m.label} (${m.costLabel})` }))
  ),
];
