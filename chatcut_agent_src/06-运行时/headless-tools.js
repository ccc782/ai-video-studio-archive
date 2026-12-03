import { R as resolveHeadlessProfile, am as BackendAuth, dd as createExternalMcpCatalog, d6 as matchLocalProjectEntry, i as isFullId, dK as assertPersistedDesktopCompatibility, cY as FILE_REF_SKIP_TOOLS, cZ as resolveFileRefArgs, cS as isConnectorTool, cA as desktopGenerationToolDefinition, dl as DESKTOP_GENERATION_TOOL_NAMES, dL as desktopDiscoveryAccess, dM as readProjectLocationRegistry, m as managedProjectPath, cX as validateProjectFiles, dN as readProjectCoverUrl, dr as desktopProjectListResult, bo as manageSkill, bR as manageSkillOnDesktop, c as createLocalProjectPackage, dO as rememberLocalProjectPath, ds as buildLocalProjectResult, dc as restoredCloudProjectResult, d8 as findLocalProjectForDeletion, dx as browseDesktopLibrary, br as createSearchStockMediaTool, d3 as manageDesignStyle, by as manageDesignStyleTool, aN as createDesignStyleTransport, bJ as createAccountMemory, cr as desktopGenerationNeedsProject, dz as assertGenerationEnabled, d0 as searchFonts, cV as desktopToolSurfaceDefinition, dw as HEADLESS_GENERATION_ATTRIBUTION, d1 as desktopGenerationConfirmationMode, y as matchesIdReference, dP as readLocalProjectLocations, dQ as isDeletedLocalProject, bD as runManageCharacter, bC as runManageProduct, ck as verifyMcpInvocationCapability, dR as uploadGenerationFile, bB as findLocalFile } from "./file-ref-args-DuLev8h5.js";
import { existsSync, readFileSync } from "node:fs";
import { i as isRecord } from "./is-record-De4unD35.js";
import { r as resolveDesktopRuntimeProfile, b as runtimeSourceForMcp, c as createTokenStore } from "./telemetry-sink-CDZW6C-f.js";
import { q as requireMcpUserDataPath, bs as CHATCUT_APP_MCP_SERVER, K as desktopToolPrerequisite, bJ as APP_TOOL_NAMES, bB as desktopAppRequired, bu as requiresDesktopProjectId, bv as projectIdRequired, bx as WINDOW_TOOL_NAMES, by as desktopWindowRequired, b1 as uuid, bA as activeProjectResult, o as object, aC as number, aD as string, aG as boolean, bc as forwardToolCall, aS as postBackendJson, bd as fetchToolManifest } from "./desktop-tool-prerequisites-CxeLAA5a.js";
import { randomUUID } from "node:crypto";
import path__default from "node:path";
import "@chatcut/flux/converters/memory-to-stored-converter";
import "node:fs/promises";
import "./index.desktop-D-GE3xee.js";
import "@chatcut/flux/contracts";
import "@chatcut/flux/project/model-integrity";
import "node:child_process";
import "node:readline";
import "node:stream";
import "fs";
import "http";
import "crypto";
import "@chatcut/flux/assets/source-file";
import "@chatcut/flux/assets/content-identity/file";
import "node:os";
import "node:url";
import "@chatcut/flux/assets/media-file-types";
import "./feature-access-XeQejWiK.js";
import "sharp";
import "node:async_hooks";
import "node:timers/promises";
import "./acp-agent-ClvGTpNx.js";
import "archiver";
import "acorn";
import "acorn-walk";
import "parse5";
import "sucrase";
import "@chatcut/flux/animation/keyframes";
import "@chatcut/flux/mask-control";
import "@chatcut/flux/color-grade";
import "@chatcut/flux/builtins/pixel-effects";
import "@chatcut/flux/schemas";
import "@chatcut/flux/appearance/settings";
import "@chatcut/flux/appearance/catalog";
import "@chatcut/flux/state";
import "@chatcut/flux/appearance/item";
import "@chatcut/flux/speed-curve";
import "@chatcut/flux/time";
import "@chatcut/flux/item-controls";
import "@chatcut/flux/timeline/item-type-guards";
import "@chatcut/flux/timeline/pixel-effect-range";
import "@chatcut/flux/timeline/pixel-effect-target";
import "@chatcut/flux/timeline/timeline-range";
import "@chatcut/flux/timeline/timeline-tracks";
import "@chatcut/flux/captions";
import "@chatcut/flux/builtins/audio-effects";
import "@chatcut/flux/processing-capabilities";
import "@chatcut/flux/timeline-groups";
import "@chatcut/flux/timeline-relation-records";
import "@chatcut/flux/timeline-clip-links";
import "@chatcut/flux/mask";
import "@chatcut/flux/colors";
import "@chatcut/flux/processing/configuration";
import "@chatcut/flux/builtins";
import "@chatcut/flux/pixel-effect-rules";
import "@chatcut/flux/video-source-audio";
import "@chatcut/flux/media/video-source-audio";
import "@chatcut/flux/assets/properties";
import "@chatcut/flux/timeline/track-audio-state";
import "@chatcut/flux/builtins/audio-transitions";
import "@chatcut/flux/builtins/pixel-transitions";
import "@chatcut/flux/abort";
import "@chatcut/flux/timeline-relations";
import "node:module";
import "exifr";
import "yaml";
import "@chatcut/flux/animation/property-animation";
import "@chatcut/flux/lower-bound";
import "./_commonjsHelpers-DWwsNxpa.js";
import "node:buffer";
import "@chatcut/flux/project/files";
import "@chatcut/flux/builtins/index";
import "@chatcut/flux/builtins/pixel-effect-rules";
function createHeadlessMcpTools(options) {
  const { profile } = resolveHeadlessProfile(options.hostOptions);
  const fetch = options.hostOptions.backendFetch ?? globalThis.fetch;
  const store = createTokenStore({
    filePath: () => path__default.join(options.userDataPath, "auth-token.json"),
    scope: () => ({
      backendOrigin: profile.backendOrigin,
      profileId: profile.id
    })
  });
  const authStore = options.hostOptions.authStore ?? store;
  const currentAccount = () => authStore.loadAuthTokens() ?? authStore.loadRenewableSession();
  let runtime;
  const projectRuntime = () => runtime ??= import("./project-runtime-BCRzPl9n.js").then((n) => n.dG).then(
    ({ HeadlessProjectRuntime: Runtime }) => new Runtime({
      ...options.hostOptions,
      canUseWriting: options.hostOptions.canUseWriting ?? (() => desktopDiscoveryAccess(profile, currentAccount()?.user).devOnly(
        "writing"
      ))
    })
  );
  const accountSessionId = randomUUID();
  const accountAuth = new BackendAuth({
    backendUrl: profile.backendUrl,
    fetch,
    store: authStore,
    onExpired: () => console.error(
      `Sign in to ${profile.appName}: the saved session has expired.`
    )
  });
  const accountWork = new AbortController();
  const catalog = createExternalMcpCatalog({
    userDataPath: options.userDataPath,
    profile,
    store: authStore,
    fetch,
    sessionId: accountSessionId,
    signal: accountWork.signal
  });
  const context = options.context;
  const runtimeSource = context?.runtimeSource ?? runtimeSourceForMcp(
    context?.mcpClient ?? "unknown",
    CHATCUT_APP_MCP_SERVER
  );
  const forwardOptions = (jwt, signal) => ({
    backendUrl: profile.backendUrl,
    jwt,
    projectId: null,
    sessionId: accountSessionId,
    mcpClient: context?.mcpClient,
    runtimeSource,
    telemetry: options.telemetry,
    signal
  });
  let watchingManifest;
  function listTools() {
    const value = catalog.read(context, options.telemetry);
    if (value.refreshing && value.refreshing !== watchingManifest) {
      watchingManifest = value.refreshing;
      void value.refreshing.then((tools) => {
        if (tools && !retiring) options.onManifestChanged?.();
      }).catch((error) => {
        if (!retiring)
          console.warn("Desktop backend tool manifest unavailable", error);
      }).finally(() => {
        if (watchingManifest === value.refreshing)
          watchingManifest = void 0;
      });
    }
    return value;
  }
  function externalGenerationAuthorized() {
    if (!options.invocationCapability) return false;
    try {
      const expected = readFileSync(
        path__default.join(options.userDataPath, "mcp-invocation-capability"),
        "utf8"
      ).trim();
      return verifyMcpInvocationCapability(
        expected,
        options.invocationCapability
      );
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      return false;
    }
  }
  const forward = (name, args, input) => forwardToolCall(name, args, input, { fetch });
  let retiring = false;
  const pending = /* @__PURE__ */ new Set();
  const handing = /* @__PURE__ */ new Map();
  const overlaps = (left, right) => left === right || matchesIdReference(left, right) || matchesIdReference(right, left);
  const assertActive = () => {
    if (retiring)
      throw new Error(
        "This project runtime is handing work to Desktop. Retry after it connects."
      );
  };
  const track = async (run, reference, scoped = true) => {
    assertActive();
    if (scoped && [...handing.keys()].some(
      (target) => !reference || overlaps(target, reference)
    ))
      throw new Error(
        "This Project is handing its accepted work to Desktop. Retry after it opens."
      );
    const call = Promise.resolve().then(run);
    const record = { reference, scoped, call };
    pending.add(record);
    try {
      return await call;
    } finally {
      pending.delete(record);
    }
  };
  const entries = (reference) => readLocalProjectLocations(options.userDataPath, reference);
  const resolveProject = async (reference) => {
    const projects = await entries(reference);
    const match = matchLocalProjectEntry(projects, reference);
    const project = match && projects.find((candidate) => candidate.projectId === match.projectId);
    if (!project?.projectPath || project.locationStatus !== "available" || isDeletedLocalProject(options.userDataPath, project.projectId) || existsSync(
      path__default.join(
        options.userDataPath,
        "project-deletions",
        project.projectId + ".json"
      )
    ))
      throw new Error(
        `Local Project ${reference} is missing or unavailable. Locate its package in Desktop before retrying.`
      );
    return project;
  };
  const readLocalProject = async (name, args, projectId, signal) => {
    const project = await resolveProject(projectId);
    return (await projectRuntime()).callTool(
      project.projectId,
      project.projectPath,
      name,
      args,
      { signal }
    );
  };
  return {
    listTools,
    callTool: (name, input, extra) => track(
      async () => {
        const requestSignal = extra?.signal;
        const signal = requestSignal ? AbortSignal.any([accountWork.signal, requestSignal]) : accountWork.signal;
        signal.throwIfAborted();
        assertPersistedDesktopCompatibility(options.userDataPath);
        const args = FILE_REF_SKIP_TOOLS.has(name) ? input : await resolveFileRefArgs(input, void 0, [
          "projectId",
          ...name === "edit_asset" ? ["text", "contentFile"] : []
        ]);
        const { projectId: routingProjectId, ...projectArgs } = args;
        const reference = typeof routingProjectId === "string" ? routingProjectId.trim() : "";
        const account = currentAccount();
        const requireAccount = () => accountAuth.requireTokens(signal);
        const getBackend = async () => {
          const tokens = await requireAccount();
          return accountAuth.backendForJwt(tokens.jwt, tokens.userId);
        };
        if (isConnectorTool(name) && !account?.userId) await requireAccount();
        const knownTool = listTools().tools.some(
          (tool) => tool.name === name
        );
        if (!knownTool && !(desktopGenerationToolDefinition(name) && DESKTOP_GENERATION_TOOL_NAMES.has(name)))
          return desktopToolPrerequisite(
            "TOOL_UNAVAILABLE",
            name,
            `Tool "${name}" is unavailable on this ChatCut Desktop connection. Use tools/list for current definitions.`
          );
        if (APP_TOOL_NAMES.has(name)) return desktopAppRequired(name);
        if (!reference && requiresDesktopProjectId(name))
          return projectIdRequired(name);
        if (WINDOW_TOOL_NAMES.has(name)) return desktopWindowRequired(name);
        if (isConnectorTool(name)) {
          const tokens = await requireAccount();
          if (name !== "list_connectors" && name !== "discover_connectors")
            return desktopWindowRequired(name);
          const { readStoppedConnectors } = await import("./stopped-connectors-GpvhBwmH.js");
          if (reference) await resolveProject(reference);
          return readStoppedConnectors(
            name,
            projectArgs,
            desktopDiscoveryAccess(profile, tokens.user).connector,
            accountAuth.backendForJwt(tokens.jwt, tokens.userId),
            signal,
            () => {
              if (currentAccount()?.userId !== tokens.userId)
                throw new Error(
                  "ChatCut account changed. Reconnect before using connectors."
                );
            }
          );
        }
        if ((name === "target_project" || name === "create_project") && args.openWindow === true)
          return desktopAppRequired(name);
        if (name === "validate_project") {
          const projectId = uuid().parse(routingProjectId);
          const directory = readProjectLocationRegistry(options.userDataPath).projects[projectId]?.path ?? managedProjectPath(
            path__default.join(options.userDataPath, "projects"),
            projectId
          );
          return result(
            await validateProjectFiles(directory, projectId, signal)
          );
        }
        if (name === "get_active_project")
          return activeProjectResult(null, !!account);
        if (name === "list_projects") {
          const empty = { structuredContent: { projects: [] } };
          const backend = !account ? empty : await requireAccount().then(
            (tokens) => forward(
              name,
              projectArgs,
              forwardOptions(tokens.jwt, signal)
            )
          ).catch((error) => ({
            accountCatalogUnavailable: error
          }));
          signal.throwIfAborted();
          const local = await entries().then(
            async (projects) => {
              const sessionDataPath = options.sessionDataPath ?? options.userDataPath;
              const rows = await Promise.all(
                projects.map(async (project2) => {
                  if (project2.locationStatus !== "available") return project2;
                  const thumbnailUrl = await readProjectCoverUrl(
                    sessionDataPath,
                    project2.projectId
                  ).catch(() => void 0);
                  return thumbnailUrl === void 0 ? project2 : { ...project2, thumbnailUrl };
                })
              );
              return { projects: rows, error: void 0 };
            },
            (error) => ({ projects: null, error })
          );
          signal.throwIfAborted();
          return desktopProjectListResult(
            backend,
            local.projects,
            void 0,
            local.error
          );
        }
        if (name === manageSkill.name) {
          const tokens = await requireAccount();
          const localProjectId = reference ? matchLocalProjectEntry(await entries(reference), reference)?.projectId : void 0;
          return manageSkillOnDesktop({
            localProjectId,
            rawArgs: projectArgs,
            externalCaller: { scope: "external", managed: false, context },
            signal,
            forwardToolCall: forward,
            forwardOptions: forwardOptions(tokens.jwt, signal)
          });
        }
        if (name === "create_project") {
          const input2 = object({
            name: string().optional(),
            description: string().nullable().optional(),
            compositionWidth: number().int().positive().optional(),
            compositionHeight: number().int().positive().optional()
          }).parse(projectArgs);
          const created = await createLocalProjectPackage(
            path__default.join(options.userDataPath, "projects"),
            { ...input2, name: input2.name?.trim() || "Untitled Project" }
          );
          await rememberLocalProjectPath(
            options.userDataPath,
            created.projectId,
            created.projectPath,
            { name: created.name }
          );
          return buildLocalProjectResult(
            created.projectId,
            {
              status: "project-created",
              openWindow: false,
              trackId: created.trackId,
              ..."compositionWidth" in input2 ? { compositionWidth: input2.compositionWidth } : {},
              ..."compositionHeight" in input2 ? { compositionHeight: input2.compositionHeight } : {}
            },
            readLocalProject,
            signal
          );
        }
        if (name === "duplicate_project") {
          const parsed = object({
            projectId: string().min(1),
            activate: boolean().optional(),
            name: string().optional()
          }).strict().parse(args);
          if (parsed.activate !== false) return desktopAppRequired(name);
          const project2 = await resolveProject(reference);
          const runtime2 = await projectRuntime();
          const { createProjectDuplicator } = await import("./duplicate-project-Dty6ldsY.js").then((n) => n.f);
          const copy = await runtime2.withProjectRead(
            project2.projectId,
            project2.projectPath,
            ({ media }) => createProjectDuplicator({
              projectsRoot: () => path__default.join(options.userDataPath, "projects"),
              findRememberedProjectPath: () => project2.projectPath,
              isProjectOpen: () => false,
              rememberProjectPath: (id, path2, metadata) => rememberLocalProjectPath(
                options.userDataPath,
                id,
                path2,
                metadata
              ),
              readOpenProject: () => {
                throw new Error("Project window unavailable.");
              },
              readMediaFileInfo: (source) => media.readInfo(source),
              cloneCatalog: () => {
                throw new Error("The project could not be read locally.");
              },
              cloneCloudMedia: () => {
                throw new Error(
                  "This operation needs the running ChatCut app."
                );
              }
            })(
              { sourceProjectId: project2.projectId, name: parsed.name },
              signal
            )
          );
          return {
            content: [
              {
                type: "text",
                text: `Project copied: ${copy.name}. Project ID: ${copy.newProjectId}.`
              }
            ],
            structuredContent: {
              name: copy.name,
              newProjectId: copy.newProjectId,
              itemCount: copy.itemCount,
              trackCount: copy.trackCount,
              sourceProjectId: project2.projectId,
              projectId: copy.newProjectId,
              status: "project-duplicated"
            }
          };
        }
        if (name === "restore_project") {
          if (args.openWindow !== false)
            return desktopToolPrerequisite(
              "DESKTOP_APP_REQUIRED",
              name,
              "Start Desktop to restore and open the project, or pass openWindow=false to restore it in your account while Desktop is stopped."
            );
          const tokens = await requireAccount();
          return restoredCloudProjectResult(
            await forward(
              name,
              { projectId: reference },
              forwardOptions(tokens.jwt, signal)
            )
          );
        }
        if (name === "delete_project") {
          const local = await findLocalProjectForDeletion(
            options.userDataPath,
            reference
          );
          if (local) return desktopAppRequired(name);
          const tokens = await requireAccount();
          return forward(
            name,
            { projectId: reference },
            forwardOptions(tokens.jwt, signal)
          );
        }
        if (name === "record_screen") {
          return desktopAppRequired(name);
        }
        if (name === "browse_library" && !reference) {
          const { createHeadlessLutListing } = await import("./lut-listing-DZk-TMm3.js");
          return browseDesktopLibrary(projectArgs, {
            backend: getBackend,
            signal,
            listLuts: () => createHeadlessLutListing(options.hostOptions)
          });
        }
        if (name === "search_stock_media" && !reference) {
          const backend = await getBackend();
          const tool = createSearchStockMediaTool({
            requestStockMediaSearch: (input2) => postBackendJson(
              backend,
              "/agent-bridge/stock-media-search",
              input2,
              { signal }
            )
          });
          const args2 = object(tool.inputSchema).parse(projectArgs);
          return tool.handler(
            {
              query: args2.query,
              category: args2.category,
              kind: args2.kind,
              limitPerPlatform: args2.limitPerPlatform,
              orientation: args2.orientation,
              platforms: args2.platforms
            },
            { signal }
          );
        }
        if (name === manageDesignStyle.name && !reference) {
          const tool = manageDesignStyleTool({
            designStyles: createDesignStyleTransport(getBackend),
            projectId: null,
            userId: "local"
          });
          return tool.handler(
            manageDesignStyle.schema.parse(projectArgs),
            { signal }
          );
        }
        if ((name === "manage_character" || name === "manage_product") && !reference) {
          const backend = await getBackend();
          const run = name === "manage_character" ? runManageCharacter : runManageProduct;
          const receipt = await run(projectArgs, {
            backend,
            projectId: null,
            signal,
            findSourceFile: async (source) => {
              const path2 = await findLocalFile(source);
              return path2 ? { path: path2 } : "needs-project";
            },
            uploadFile: uploadGenerationFile
          });
          return {
            content: [
              { type: "text", text: JSON.stringify(receipt) }
            ]
          };
        }
        if (name === "manage_memory") {
          const receipt = await createAccountMemory(await getBackend()).apply(
            projectArgs,
            { surface: "mcp", projectId: reference || null, runtimeSource },
            signal
          );
          return {
            content: [
              { type: "text", text: JSON.stringify(receipt) }
            ]
          };
        }
        if (name === "read_billing" || name === "manage_voice" && !reference) {
          if (desktopGenerationNeedsProject(name, projectArgs))
            return projectIdRequired(name);
          const backend = await getBackend();
          await assertGenerationEnabled(
            name,
            projectArgs,
            () => fetchToolManifest(forwardOptions(backend.jwt, signal), {
              fetch
            }),
            signal
          );
          const { callAccountGenerationTool } = await import("./account-generation-tools-D1LxjQeN.js");
          return callAccountGenerationTool(name, projectArgs, {
            ...backend,
            signal,
            sessionId: accountSessionId,
            runtimeSource
          });
        }
        if (name === "detect_people" || name === "submit_video_remake") {
          return desktopAppRequired(name);
        }
        if (name === searchFonts.name) {
          const { query } = searchFonts.schema.parse(projectArgs);
          const { searchFontCatalog } = await import("./font-catalog-search-Dx1t1LPh.js");
          signal.throwIfAborted();
          return searchFontCatalog(query);
        }
        const definition = desktopToolSurfaceDefinition(name);
        const hasBackendContract = !definition;
        if (hasBackendContract) {
          const tokens = await requireAccount();
          return forward(
            name,
            projectArgs,
            forwardOptions(tokens.jwt, signal)
          );
        }
        const project = await resolveProject(reference);
        assertActive();
        if (name === "target_project") {
          return buildLocalProjectResult(
            project.projectId,
            {
              status: "project-targeted",
              openWindow: false
            },
            readLocalProject,
            signal
          );
        }
        if (name === "export" && projectArgs.format === "pdf" && !options.hostOptions.documentPdf)
          return desktopAppRequired(name);
        let generationUserId;
        if (desktopGenerationToolDefinition(name) && !(name === "track_progress" && (args.target === "export" || args.target === "transcription"))) {
          const tokens = await requireAccount();
          generationUserId = tokens.userId;
          await assertGenerationEnabled(
            name,
            projectArgs,
            () => fetchToolManifest(forwardOptions(tokens.jwt, signal), {
              fetch
            }),
            signal
          );
          if (generationUserId !== currentAccount()?.userId)
            throw new Error(
              "The ChatCut account changed before the tool started. Retry with the current account."
            );
        }
        return (await projectRuntime()).callTool(
          project.projectId,
          project.projectPath,
          name,
          projectArgs,
          {
            ...isRecord(extra) ? extra : {},
            signal,
            [HEADLESS_GENERATION_ATTRIBUTION]: {
              runtimeSource,
              sessionId: accountSessionId,
              ...generationUserId ? {
                userId: generationUserId,
                confirmationMode: desktopGenerationConfirmationMode(
                  "external",
                  externalGenerationAuthorized()
                )
              } : {}
            }
          }
        );
      },
      typeof input.projectId === "string" ? input.projectId.trim() : void 0,
      ![
        "get_active_project",
        "list_projects",
        "create_project",
        manageSkill.name
      ].includes(name)
    ),
    handoff: (reference) => {
      assertActive();
      reference = reference.trim();
      const existing = handing.get(reference);
      if (existing) return existing;
      const transferring = Promise.resolve().then(async () => {
        const accepted = [...pending].filter(
          (record) => record.scoped && (!record.reference || overlaps(reference, record.reference))
        ).map((record) => record.call);
        if (!runtime && !accepted.length) return;
        const local = matchLocalProjectEntry(
          await entries(reference),
          reference
        );
        const projectId = local?.projectId ?? (isFullId(reference) ? reference : void 0);
        await Promise.allSettled(accepted);
        if (projectId && runtime)
          await (await runtime).closeProject(projectId, { handoff: true });
      }).finally(() => {
        if (handing.get(reference) === transferring)
          handing.delete(reference);
      });
      handing.set(reference, transferring);
      return transferring;
    },
    close: async ({ settle = false } = {}) => {
      retiring = true;
      accountWork.abort(
        new Error("The headless account tool host is closing.")
      );
      const outcomes = await Promise.allSettled([
        runtime?.then((project) => project.close({ settle })),
        ...[...pending].map((record) => record.call),
        ...handing.values()
      ]);
      if (outcomes[0]?.status === "rejected") throw outcomes[0].reason;
    }
  };
}
function createHeadlessMcpToolsFromEnvironment(input = {}) {
  const userDataPath = requireMcpUserDataPath();
  const desktopExecutable = process.env.CHATCUT_MCP_DESKTOP_EXE_PATH?.trim();
  const packaged = process.env.CHATCUT_MCP_IS_PACKAGED === "1";
  const languages = process.env.CHATCUT_MCP_SYSTEM_LANGUAGES;
  const appRoot = path__default.resolve(path__default.dirname(process.argv[1] ?? ""), "../../..");
  const launcher = desktopExecutable ? {
    command: desktopExecutable,
    appDirectory: packaged ? void 0 : appRoot
  } : void 0;
  const runtimeProfile = process.env.CHATCUT_MCP_RUNTIME_PROFILE ? JSON.parse(process.env.CHATCUT_MCP_RUNTIME_PROFILE) : resolveDesktopRuntimeProfile({
    allowEnvironmentOverrides: true,
    env: {
      ...process.env,
      CHATCUT_DESKTOP_PROFILE: process.env.CHATCUT_MCP_PROFILE,
      CHATCUT_BACKEND_URL: process.env.CHATCUT_MCP_BACKEND_BASE_URL,
      VITE_FRONTEND_URL: process.env.CHATCUT_MCP_EDITOR_BASE_URL
    }
  });
  return createHeadlessMcpTools({
    ...input,
    userDataPath,
    sessionDataPath: process.env.CHATCUT_MCP_SESSION_DATA,
    hostOptions: {
      userDataPath,
      screenplaySystemLanguages: languages ? () => languages.split(",") : void 0,
      runtimeProfile,
      ...launcher && {
        screenplayFontDirectory: path__default.join(appRoot, "out", "renderer"),
        documentPdf: async (markdown, title, signal) => {
          const { printDocumentPdfWithDesktop } = await import("./print-pdf-cjjFafEJ.js");
          return printDocumentPdfWithDesktop(launcher, markdown, title, signal);
        },
        screenplayPdf: async (request, signal) => {
          const { printScreenplayPdfWithDesktop } = await import("./print-pdf-cjjFafEJ.js");
          return printScreenplayPdfWithDesktop(launcher, request, signal);
        }
      },
      profile: runtimeProfile.id === "production" ? "production" : runtimeProfile.id === "beta" ? "beta" : "local",
      nativeHost: {
        artifactsDir: process.env.CHATCUT_MCP_FLUX_ARTIFACTS_DIR,
        nodePath: process.env.CHATCUT_MCP_NATIVE_NODE
      },
      ytDlpPath: process.env.CHATCUT_MCP_YT_DLP,
      skillsSourceDir: process.env.CHATCUT_MCP_SKILLS_DIR,
      filmLutsDirectory: process.env.CHATCUT_MCP_FILM_LUTS_DIR,
      bundledModelsRoot: process.env.CHATCUT_MCP_MODELS_DIR?.trim() || void 0
    }
  });
}
function result(structuredContent) {
  return {
    content: [
      { type: "text", text: JSON.stringify(structuredContent, null, 2) }
    ],
    structuredContent
  };
}
export {
  createHeadlessMcpTools,
  createHeadlessMcpToolsFromEnvironment
};
