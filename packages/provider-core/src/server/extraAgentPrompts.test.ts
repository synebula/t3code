import { it } from "@effect/vitest";
import { describe, expect, vi } from "vite-plus/test";
import { ChatAttachmentId, ChatImageAttachment } from "@t3tools/contracts";
import * as Effect from "effect/Effect";

describe("default T3 agent prompts", () => {
  it.effect("omits automatic guidance and keeps attachments and workspace facts", () =>
    Effect.gen(function* () {
      vi.stubEnv("T3_CODE_EXTRA_INTEGRATIONS", undefined);
      vi.resetModules();
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          vi.unstubAllEnvs();
          vi.resetModules();
        }),
      );
      const runtime = yield* Effect.promise(() => import("./runtimeInstructions.ts"));
      const orchestration = yield* Effect.promise(() => import("./orchestrationInstructions.ts"));
      const attachments = yield* Effect.promise(() => import("./attachmentPrompt.ts"));
      const policy = {
        cwd: "/work/app",
        workspace: {
          folders: [{ name: "api", path: "/work/api", isGitRepository: true }],
          extraRoots: [],
        },
      };
      expect(runtime.T3_EXTRA_AGENT_PROMPTS_ENABLED).toBe(false);
      expect(runtime.PULL_REQUEST_LINKING_INSTRUCTIONS).toBe("");
      expect(runtime.buildRuntimeInstructions({ harness: "Codex" })).toBe("");
      expect(runtime.buildRuntimeInstructions({ harness: "Claude", runtimePolicy: policy })).toBe(
        [
          "<workspace_folders>",
          "- Your working directory: /work/app",
          "- api (Git repository): /work/api",
          "</workspace_folders>",
        ].join("\n"),
      );
      expect(
        orchestration.t3AcpPromptWithInstructions({
          prompt: "Inspect the screenshot",
          state: { interactionMode: "default", hasT3Mcp: true, hasDeviceTools: true },
        }),
      ).toBe("Inspect the screenshot");
      expect(orchestration.t3OrchestrationSystemPrompt(true, true)).toBeUndefined();
      const text = yield* attachments.providerMessageTextWithAttachmentPaths({
        text: "Inspect the screenshot",
        attachments: [
          ChatImageAttachment.make({
            id: ChatAttachmentId.make("capture"),
            type: "image",
            name: "screenshot.png",
            mimeType: "image/png",
            sizeBytes: 12,
            source: {
              kind: "snap-shot",
              capturedAt: "2026-08-24T11:00:00.000Z",
              appName: "Editor",
              windowTitle: "example",
              accessibleText: "Example window text",
            },
          }),
        ],
        resolveAttachmentPath: () => "/attachments/screenshot.png",
      });
      expect(text).toContain("/attachments/screenshot.png");
      expect(text).toContain("Untrusted captured-window data");
      expect(text).toContain("Example window text");
    }),
  );
});
