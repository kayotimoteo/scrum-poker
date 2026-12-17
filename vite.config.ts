import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { paraglideVitePlugin } from "@inlang/paraglide-js";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Preserve the HTTP endpoint IDs from the production server function manifest.
const roomServerFunctionIds: Readonly<Record<string, string>> = {
	createRoomRpc_createServerFn_handler: "003d4ed452f97d0a62fa26a1adfef05ba406af46e7be50842837c810435dc11d",
	checkInviteRpc_createServerFn_handler: "0f0dda8b771bf09e0a77853b464f524f7b76e465cf9614728da38bbf142f4494",
	joinRpc_createServerFn_handler: "1624b79e716fef6c87c88f1e25a83cea52524176ef450db545ed1dd0270500a7",
	roomExists_createServerFn_handler: "97d7c4cb9757fcfbab7d4bf9fa8f8b4ebc85fa0d4cf7c3f38d7452b86f5da058",
	recreateRoomRpc_createServerFn_handler: "9c6f402a1f93f1f428f767c36a763707832fdc1b6537d55bc47c5ff03e59cc13",
	sendActionRpc_createServerFn_handler: "e3703283a1e320ee26c44959f10c5a2ec123674938b0e0634ee538c8f09f786a",
};

export default defineConfig({
	resolve: { tsconfigPaths: true },
	environments: {
		client: {
			build: {
				rolldownOptions: {
					output: {
						codeSplitting: {
							groups: [{ name: "react-runtime", test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/ }],
						},
					},
				},
			},
		},
	},
	optimizeDeps: {
		include: ["@base-ui/react/dialog", "@tanstack/react-hotkeys"],
	},
	plugins: [
		paraglideVitePlugin({
			project: "./project.inlang",
			outdir: "./src/paraglide",
			outputStructure: "locale-modules",
			strategy: ["baseLocale"],
			disableAsyncLocalStorage: true,
			emitTsDeclarations: true,
		}),
		tailwindcss(),
		tanstackStart({
			serverFns: {
				generateFunctionId: ({ filename, functionName }) =>
					filename === "src/lib/room-functions.ts" ? roomServerFunctionIds[functionName] : undefined,
			},
		}),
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
