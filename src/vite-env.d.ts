/// <reference types="vite/client" />

export type DreamSample = {
  varied: boolean;
  sig: number;
  nz: number;
};

declare global {
  interface Window {
    __GROK_DREAM__?: {
      mode: string;
      reacted: number;
      catalog: string[];
      sample: () => DreamSample;
    };
  }
}

export {};
