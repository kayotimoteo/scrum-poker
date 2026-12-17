import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
	resolve: { tsconfigPaths: true },
	optimizeDeps: {
		include: ["@base-ui/react/dialog", "@tanstack/react-hotkeys"],
	},
	plugins: [
		tailwindcss(),
		tanstackStart(),
		react(),
		cloudflare({
			viteEnvironment: {
				name: "ssr",
			},
		}),
	],
	server: {
		allowedHosts: ["desktop-qeod350.tail184180.ts.net"],
	},
});
