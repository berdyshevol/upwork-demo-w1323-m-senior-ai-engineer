'use client';
// Visitor's own key: the call goes browser -> provider directly, never via our server.
import { generateText, type LanguageModel } from 'ai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAI } from '@ai-sdk/openai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import type { Byok } from './byok';

export function getModel(cfg: Byok): LanguageModel {
  switch (cfg.provider) {
    case 'anthropic':
      return createAnthropic({
        apiKey: cfg.apiKey,
        headers: { 'anthropic-dangerous-direct-browser-access': 'true' },
      })(cfg.model);
    case 'openai':
      return createOpenAI({ apiKey: cfg.apiKey })(cfg.model);
    case 'google':
      return createGoogleGenerativeAI({ apiKey: cfg.apiKey })(cfg.model);
    default:
      throw new Error(`Unsupported provider ${cfg.provider}`);
  }
}

/** Rewrites the seed-grounded draft with the visitor's model. `mock` is deterministic for tests. */
export async function generateReply(cfg: Byok, system: string, prompt: string, draft: string): Promise<string> {
  if (cfg.provider === 'mock') return `[mock model] ${draft}`;
  const { text } = await generateText({ model: getModel(cfg), system, prompt, maxOutputTokens: 300 });
  return text.trim() || draft;
}
