/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 管理后台入口地址（见 .env.*） */
  readonly VITE_ADMIN_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
