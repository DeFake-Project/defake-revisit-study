/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_SHOW_TEST_STUDIES?: string;
  /** 'true' when a production build must use the `dev-` data, such as a branch preview. */
  readonly VITE_USE_DEV_DATA?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare const __REVISIT_BUILD_VERSION__: string;
