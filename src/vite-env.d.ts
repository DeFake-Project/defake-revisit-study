/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_SHOW_TEST_STUDIES?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare const __REVISIT_BUILD_VERSION__: string;
