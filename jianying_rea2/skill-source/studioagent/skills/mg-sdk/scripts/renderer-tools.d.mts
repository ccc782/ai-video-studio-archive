export interface CefRendererTools {
  runtimeRoot: string;
  renderer: 'cef';
  cef: {origin: string; token: string};
}
export function deployedCefTools(env?: NodeJS.ProcessEnv): Promise<CefRendererTools>;
