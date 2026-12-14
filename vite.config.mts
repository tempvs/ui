import { mkdirSync, readdirSync, renameSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// Use new URLs for bundles that previously included a source-map comment.
const scriptNames = {
  entryFileNames: "static/[name]-[hash]-bundle.js",
  chunkFileNames: "static/[name]-[hash]-bundle.js",
};

export default defineConfig(({ mode }) => {
  const target =
    process.env.TEMPVS_DEV_ORIGIN ||
    loadEnv(mode, process.cwd(), "TEMPVS_").TEMPVS_DEV_ORIGIN ||
    "https://dev.tempvs.club";
  const proxy = {
    "^/(api|auth)(/|$)": {
      target,
      changeOrigin: true,
      secure: true,
      xfwd: true,
      rewrite(path: string) {
        if (!path.startsWith("/auth/login")) return path;
        const url = new URL(path, target);
        url.searchParams.set("local", "1");
        return `${url.pathname}${url.search}`;
      },
      configure(proxyServer: import("vite").HttpProxy.ProxyServer) {
        proxyServer.on("proxyReq", (request) => {
          if (request.getHeader("origin")) request.setHeader("origin", target);
        });
      },
    },
  };

  return {
    plugins: [
      react(),
      {
        name: "archive-source-maps",
        apply: "build",
        writeBundle({ dir }) {
          if (!dir) return;
          // Different source maps can describe byte-identical code. Store
          // them in the release archive outside the shared static directory.
          const staticDirectory = join(dir, "static");
          const maps = readdirSync(staticDirectory).filter((name) =>
            name.endsWith(".map"),
          );
          const archiveDirectory = join(dir, "sourcemaps");
          mkdirSync(archiveDirectory, { recursive: true });
          for (const name of maps)
            renameSync(join(staticDirectory, name), join(archiveDirectory, name));
        },
      },
    ],
    base: "/",
    build: {
      // Preserve the deployed archive/rollback contract and HTML-last publishing.
      outDir: "build",
      assetsDir: "static",
      target: ["chrome111", "edge111", "firefox114", "safari16.4"],
      sourcemap: "hidden",
      rolldownOptions: { output: scriptNames },
    },
    worker: { rolldownOptions: { output: scriptNames } },
    server: { host: "localhost", port: 3000, strictPort: true, proxy },
    preview: { host: "localhost", port: 3000, strictPort: true, proxy },
  };
});
